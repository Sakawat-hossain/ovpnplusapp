"""Personalize a flat, unsigned OVPNPlus test package before distribution.

The credential comes from stdin only. Repack the Scripts archive and update its
XAR checksums locally. The app, daemon, and all Mach-O signatures stay intact.
"""
import gzip
import hashlib
from pathlib import Path
import re
import struct
import sys
import xml.etree.ElementTree as ET
import zlib

HEADER = struct.Struct(">4sHHQQI")
MARKER = b"OVPNPLUS_UNCONFIGURED_".ljust(256, b"_")


def digest(algorithm, data):
    return hashlib.new(algorithm.lower().replace("-", ""), data).digest()


def personalize(data, key):
    if not re.fullmatch(rb"[a-zA-Z0-9_+=./:-]{12,256}", key) or key.startswith(b"OVPNPLUS_UNCONFIGURED_"):
        raise ValueError("Invalid directory configuration")
    magic, size, version, clen, rawlen, algorithm = HEADER.unpack_from(data)
    if magic != b"xar!" or version != 1 or size < HEADER.size:
        raise ValueError("Expected a macOS flat package")
    toc = data[size:size+clen]
    heap = data[size+clen:]
    xml = zlib.decompress(toc)
    if len(xml) != rawlen:
        raise ValueError("Truncated table of contents")
    root = ET.fromstring(xml)
    if root.find(".//signature") is not None:
        raise ValueError("Configure before Apple Installer signing")
    check = root.find("./toc/checksum")
    start = int(check.findtext("offset"))
    end = start + int(check.findtext("size"))
    if heap[start:end] != digest(check.get("style"), toc):
        raise ValueError("Invalid package checksum")
    scripts, = [e.find("data") for e in root.findall("./toc/file") if e.findtext("name") == "Scripts"]
    offset = int(scripts.findtext("offset"))
    length = int(scripts.findtext("length"))
    compressed = heap[offset:offset+length]
    encoding = scripts.find("encoding").get("style")
    if encoding == "application/x-gzip":
        original = zlib.decompress(compressed, wbits=47)
    elif encoding == "application/octet-stream":
        original = compressed
    else:
        raise ValueError(f"Unsupported Scripts encoding {encoding}")
    if original[:2] == b"\x1f\x8b":
        inner = gzip.decompress(original)
        is_gzip = True
    else:
        inner, is_gzip = original, False
    if inner.count(MARKER) != 1 or not inner.startswith((b"070707", b"070701")):
        raise ValueError("Expected exactly one OVPNPlus configuration in the cpio archive")
    inner = inner.replace(MARKER, key.ljust(256, b" "))
    raw = gzip.compress(inner, mtime=0) if is_gzip else inner
    if encoding == "application/x-gzip":
        updated = gzip.compress(raw, mtime=0) if compressed.startswith(b"\x1f\x8b") else zlib.compress(raw)
    else:
        updated = raw
    for name, before, after in (("archived-checksum", compressed, updated), ("extracted-checksum", original, raw)):
        node = scripts.find(name)
        if node is None:
            continue
        if digest(node.get("style"), before).hex() != node.text.lower():
            raise ValueError("Corrupt installer scripts")
        node.text = digest(node.get("style"), after).hex()
    scripts.find("length").text = str(len(updated))
    scripts.find("size").text = str(len(raw))
    for node in root.findall(".//data/offset"):
        old = int(node.text)
        if old >= offset+length:
            node.text = str(old + len(updated) - length)
    xml = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    toc = zlib.compress(xml)
    if end > offset:
        raise ValueError("Unexpected checksum placement")
    return b"".join((HEADER.pack(magic, size, version, len(toc), len(xml), algorithm),
                     data[HEADER.size:size], toc, heap[:start], digest(check.get("style"), toc),
                     heap[end:offset], updated, heap[offset+length:]))


if __name__ == "__main__":
    result = personalize(Path(sys.argv[1]).read_bytes(), sys.stdin.buffer.readline().strip())
    with Path(sys.argv[2]).open("xb") as f:
        f.write(result)
