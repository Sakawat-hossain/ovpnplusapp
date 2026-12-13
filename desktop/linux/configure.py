"""Configure a Linux test package on the owner's machine, never on GitHub.

Read the directory credential from stdin. Only the credential and its md5sums
entry change. Leave all executable files and their recorded permissions intact.
"""
import hashlib
import io
import os
from pathlib import Path
import re
import sys
import tarfile
import tempfile


CONFIG = "opt/ovpnplus/etc/directory.key"
MARKER = b"OVPNPLUS_UNCONFIGURED_DIRECTORY\n"
AR = b"!<arch>\n"


def read_deb(path):
    parts = {}
    with open(path, "rb") as f:
        if f.read(len(AR)) != AR:
            raise ValueError("Invalid Debian archive")
        while header := f.read(60):
            if len(header) != 60 or header[-2:] != b"`\n":
                raise ValueError("Invalid ar header")
            name = header[:16].decode().strip().rstrip("/")
            length = int(header[48:58])
            if name in parts or length < 0:
                raise ValueError("Invalid ar member")
            body = f.read(length)
            if len(body) != length:
                raise ValueError("Truncated ar member")
            parts[name] = (header, body)
            if length % 2:
                f.read(1)
    if list(parts) != ["debian-binary", "control.tar.gz", "data.tar.gz"] or parts["debian-binary"][1] != b"2.0\n":
        raise ValueError("Expected an unsigned gzip-compressed Debian package")
    return parts


def write_deb(path, parts):
    with open(path, "xb") as f:
        f.write(AR)
        for header, data in parts.values():
            f.write(header[:48] + str(len(data)).encode().ljust(10) + header[58:])
            f.write(data)
            if len(data) % 2:
                f.write(b"\n")


def rename_path(name):
    return name[2:] if name.startswith("./") else name


def rewrite(part, target, replace):
    header, body = part
    buf = io.BytesIO()
    changed = 0
    with tarfile.open(fileobj=io.BytesIO(body), mode="r:gz") as src, tarfile.open(
        fileobj=buf, mode="w:gz", compresslevel=4, format=tarfile.GNU_FORMAT
    ) as dst:
        for member in src:
            fd = src.extractfile(member) if member.isfile() else None
            if rename_path(member.name) == target:
                if not fd or member.uid != 0 or (target == CONFIG and member.mode != 0o400):
                    raise ValueError("Invalid package permissions")
                data = replace(fd.read())
                member.size = len(data)
                fd = io.BytesIO(data)
                changed += 1
            dst.addfile(member, fd)
    if changed != 1:
        raise ValueError(f"Expected a single {target}")
    return header, buf.getvalue()


def config_value(old, new):
    if old != MARKER:
        raise ValueError("Expected an unconfigured package")
    return new


def checksums(data, new):
    old_line = hashlib.md5(MARKER, usedforsecurity=False).hexdigest() + "  " + CONFIG
    new_line = hashlib.md5(new, usedforsecurity=False).hexdigest() + "  " + CONFIG
    if data.splitlines().count(old_line.encode()) != 1:
        raise ValueError("Configuration checksum mismatch")
    return data.replace(old_line.encode(), new_line.encode())


def verify(path, expected):
    parts = read_deb(path)
    with tarfile.open(fileobj=io.BytesIO(parts["control.tar.gz"][1]), mode="r:gz") as control:
        info = control.extractfile("./control").read().decode()
        if "Package: ovpnplus\n" not in info:
            raise ValueError("Unexpected package")
        sums = control.extractfile("./md5sums").read().decode().splitlines()
        for script in ("postinst", "prerm", "postrm"):
            entry = control.getmember("./" + script)
            if not entry.isfile() or entry.uid != 0 or entry.mode != 0o755:
                raise ValueError(f"Invalid permissions for {script}")
    entries = {line[34:]: line[:32] for line in sums}
    if len(entries) != len(sums) or CONFIG not in entries:
        raise ValueError("Invalid checksum manifest")
    with tarfile.open(fileobj=io.BytesIO(parts["data.tar.gz"][1]), mode="r:gz") as payload:
        for member in payload:
            if not member.isfile():
                continue
            name = rename_path(member.name)
            if member.uid != 0 or member.gid != 0 or member.mode & 0o022:
                raise ValueError(f"Unexpected ownership or mode for {name}")
            data = payload.extractfile(member).read()
            if name == CONFIG and (member.mode != 0o400 or data != expected):
                raise ValueError("Incorrect local configuration")
            if hashlib.md5(data, usedforsecurity=False).hexdigest() != entries.pop(name, None):
                raise ValueError(f"Integrity check failed for {name}")
    if entries:
        raise ValueError("Missing package files")


def configure(src, dest, key):
    if not re.fullmatch(rb"[a-zA-Z0-9_+=./:-]{12,256}", key) or key.startswith(b"OVPNPLUS_UNCONFIGURED_"):
        raise ValueError("Invalid directory configuration")
    new = key + b"\n"
    parts = read_deb(src)
    parts["data.tar.gz"] = rewrite(parts["data.tar.gz"], CONFIG, lambda old: config_value(old, new))
    parts["control.tar.gz"] = rewrite(parts["control.tar.gz"], "md5sums", lambda old: checksums(old, new))
    dest = Path(dest)
    if dest.exists():
        raise FileExistsError(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as directory:
        tmp = Path(directory) / dest.name
        write_deb(tmp, parts)
        verify(tmp, new)
        os.link(tmp, dest)
    print(hashlib.sha256(dest.read_bytes()).hexdigest(), dest.name)


if __name__ == "__main__":
    configure(sys.argv[1], sys.argv[2], sys.stdin.buffer.readline().strip())
