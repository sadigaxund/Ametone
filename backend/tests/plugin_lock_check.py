"""
Plugin builds keep their dependencies where the last good build had them (plugins.py `_write_lock`): adding or
removing a plugin does not move another plugin's libraries to whatever is newest that day; an update re-resolves
them; a plugin that needs newer ones still installs (the build resolves afresh).

Offline: small made-up wheels in a temporary folder stand in for an index (PIP_NO_INDEX, PIP_FIND_LINKS).
Usage: python backend/tests/plugin_lock_check.py
"""
import base64
import hashlib
import os
import sys
import tempfile
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


def wheel(folder, name, version, requires=(), plugin=False):
    """A minimal pure-Python wheel: a module, its metadata, an `ametone.sources` entry point when `plugin`."""
    mod = name.replace("-", "_")
    dist = f"{mod}-{version}.dist-info"
    files = {f"{mod}/__init__.py": "NAME = %r\n" % name,
             f"{dist}/METADATA": "Metadata-Version: 2.1\nName: %s\nVersion: %s\n%s" % (
                 name, version, "".join(f"Requires-Dist: {r}\n" for r in requires)),
             f"{dist}/WHEEL": "Wheel-Version: 1.0\nGenerator: check\nRoot-Is-Purelib: true\nTag: py3-none-any\n"}
    if plugin:
        files[f"{dist}/entry_points.txt"] = f"[ametone.sources]\n{mod} = {mod}\n"
    record = []
    for path, text in files.items():
        digest = base64.urlsafe_b64encode(hashlib.sha256(text.encode()).digest()).rstrip(b"=").decode()
        record.append(f"{path},sha256={digest},{len(text.encode())}")
    record.append(f"{dist}/RECORD,,")
    files[f"{dist}/RECORD"] = "\n".join(record) + "\n"
    with zipfile.ZipFile(os.path.join(folder, f"{mod}-{version}-py3-none-any.whl"), "w") as z:
        for path, text in files.items():
            z.writestr(path, text)


def installed(target):
    import importlib.metadata as md
    return {d.metadata["Name"]: d.version for d in md.distributions(path=[target])}


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-lock-")
    index = os.path.join(tmp, "index")
    os.makedirs(index)
    os.environ.update(PIP_NO_INDEX="1", PIP_FIND_LINKS=index, CACHE_DIRECTORY=os.path.join(tmp, "cache"))  # never yours
    wheel(index, "dep", "1.0")
    wheel(index, "plug-a", "1.0", ["dep"], plugin=True)
    wheel(index, "plug-b", "1.0", plugin=True)
    wheel(index, "plug-c", "1.0", ["dep>=2"], plugin=True)

    from ametone import config, plugins, sources  # noqa: F401  (config first: importing it sets the plugin folder)
    plugins._root = os.path.join(tmp, "plugins")
    os.makedirs(plugins._root)
    nxt = os.path.join(plugins._root, "next")
    build = lambda specs, fresh=False: plugins._build(specs, quiet=True, fresh=fresh)  # noqa: E731
    sources.all_sources = lambda: ["loaded"]  # as if plugins were in use: builds stay in plugins/next

    build(["plug-a"])
    lock = open(plugins._lock_path()).read().split()
    check("a good build records its libraries", lock == ["dep==1.0"], lock)
    check("the plugins themselves are not in the record", not any(x.startswith("plug-") for x in lock), lock)

    wheel(index, "dep", "2.0")  # a newer library appears
    build(["plug-a", "plug-b"])
    have = installed(nxt)
    check("adding a plugin keeps the other plugin's library", have.get("dep") == "1.0", have)
    check("the new plugin is there", have.get("plug-b") == "1.0", have)

    build(["plug-a", "plug-b"], fresh=True)
    have = installed(nxt)
    check("an update takes the newer library", have.get("dep") == "2.0", have)
    check("the record follows the update", open(plugins._lock_path()).read().split() == ["dep==2.0"])

    open(plugins._lock_path(), "w").write("dep==1.0\n")  # back to the older record
    build(["plug-a", "plug-c"])
    have = installed(nxt)
    check("a plugin that needs a newer library still installs", have.get("plug-c") == "1.0" and have.get("dep") == "2.0", have)

    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
