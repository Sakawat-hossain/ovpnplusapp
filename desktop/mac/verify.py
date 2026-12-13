"""Check local test installer integrity without logging configuration or credentials."""
import gzip
import hashlib
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
import zlib
from configure import HEADER, digest, MARKER


def verify(data, key):
    magic, size, version, clen, rawlen, algorithm = HEADER.unpack_from(data)
    if magic != b"xar!" or version != 1 or size < HEADER.size:
        raise ValueError("Invalid package header")
    toc = data[size:size+clen]
    heap = memoryview(data)[size+clen:]
    xml = zlib.decompress(toc)
    if len(xml) != rawlen:
        raise ValueError("Truncated table")
    root = ET.fromstring(xml)
    check = root.find("./toc/checksum")
    start = int(check.findtext("offset"))
    end = start + int(check.findtext("size"))
    if heap[start:end] != digest(check.get("style"), toc):
        raise ValueError("Corrupt table of contents")
    names = set()
    for item in root.findall("./toc/file"):
        name = item.findtext("name")
        metadata = item.find("data")
        if metadata is None:
            continue
        start = int(metadata.findtext("offset"))
        end = start + int(metadata.findtext("length"))
        encoded = heap[start:end]
        archived = metadata.find("archived-checksum")
        if archived is None or digest(archived.get("style"), encoded).hex() != archived.text.lower():
            raise ValueError(f"Corrupt {name}")
        names.add(name)
        if name == "Scripts":
            raw = zlib.decompress(encoded, 47) if metadata.find("encoding").get("style") == "application/x-gzip" else bytes(encoded)
            if raw.startswith(b"\x1f\x8b"):
                raw = gzip.decompress(raw)
            if MARKER in raw or raw.count(key.ljust(256, b" ")) != 1:
                raise ValueError("Incorrect directory configuration")
            if not all(name in raw for name in (b"preinstall", b"postinstall", b"directory.key")):
                raise ValueError("Incomplete installer scripts")
    if not {"Payload", "PackageInfo", "Scripts", "Bom"} <= names:
        raise ValueError("Missing required files")


if __name__ == "__main__":
    pkg = Path(sys.argv[1])
    data = pkg.read_bytes()
    verify(data, sys.stdin.buffer.readline().strip())
    print(f"{hashlib.sha256(data).hexdigest()}  {pkg.name}")
