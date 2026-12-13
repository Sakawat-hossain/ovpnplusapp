"""Make native Homebrew executables portable without bundling system frameworks."""
import pathlib
import shutil
import subprocess
import sys

Path = pathlib.Path
out = Path(sys.argv[1])
sources = {}


def run(*args):
    return subprocess.check_output(args, text=True)


def copy_binary(src):
    dest = out / src.name
    if dest in sources:
        if sources[dest] != src.resolve():
            raise ValueError(f"Library collision: {src}")
        return
    sources[dest] = src.resolve()
    shutil.copyfile(src, dest)
    dest.chmod(0o755)
    changes = []
    deps = run("otool", "-L", src).splitlines()[1:]
    if src.suffix == ".dylib":
        deps = deps[1:]
        changes.extend(["-id", "@loader_path/" + dest.name])
    for entry in deps:
        dep = entry.strip().split(" (compatibility")[0]
        if dep.startswith(("/usr/lib/", "/System/Library/")):
            continue
        lib = Path(dep.replace("@loader_path", str(src.parent)))
        if dep.startswith("@rpath/"):
            candidates = list(Path(run("brew", "--prefix").strip()).glob("opt/*/lib/" + lib.name))
            if len({c.resolve() for c in candidates}) != 1:
                raise ValueError(f"Cannot resolve {dep} for {src}")
            lib = candidates[0]
        copy_binary(lib)
        changes.extend(["-change", dep, "@loader_path/" + lib.name])
    if changes:
        subprocess.run(["install_name_tool", *changes, dest], check=True)
    subprocess.run(["codesign", "--force", "-s", "-", dest], check=True)


for name in sys.argv[2:]:
    copy_binary(Path(name))
