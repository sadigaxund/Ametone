"""Check the one-time .youtify -> .ametone move (ametone/legacy.py): no file is ever lost or changed.

Run from the repo: python backend/tests/legacy_check.py   (no server needed; delete with legacy.py)
"""
import hashlib
import os
import shutil
import stat
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ametone import legacy  # noqa: E402

fails = 0
made = []


def ok(cond, msg):
    global fails
    print(("PASS " if cond else "FAIL ") + msg)
    fails += 0 if cond else 1


def tree(path):
    """Every file under path (following the data folder whichever name it has) with its checksum."""
    out = {}
    for root, _dirs, files in os.walk(path, followlinks=True):
        for f in files:
            p = os.path.join(root, f)
            out[os.path.relpath(p, path)] = hashlib.sha256(open(p, "rb").read()).hexdigest()
    return out


def library(files):
    lib = tempfile.mkdtemp(prefix="legacy-check-")
    made.append(lib)
    for rel, data in files.items():
        p = os.path.join(lib, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "wb") as fh:
            fh.write(data)
    return lib


OLD = {".youtify/meta/a.json": b'{"track_id":"a"}', ".youtify/originals/a.opus": os.urandom(4096),
       ".youtify/stats/stats.json": b"{}", "Artist - Song.mp3": os.urandom(8192)}

# 1. only the old folder: renamed, link left, every file the same
lib = library(OLD); before = tree(lib)
legacy._done.clear(); used = legacy.lib_data(lib)
ok(used == os.path.join(lib, ".ametone"), "1 old only: uses .ametone")
ok(os.path.islink(os.path.join(lib, ".youtify")), "1 old only: .youtify is now a link")
after = {k.replace(".ametone", ".youtify", 1): v for k, v in tree(lib).items() if not k.startswith(".youtify/")}
ok(after == before, f"1 old only: all {len(before)} files byte-identical")

# 2. run again: nothing changes
before2 = tree(lib)
legacy._done.clear(); used2 = legacy.lib_data(lib)
ok(used2 == used and tree(lib) == before2 and os.path.islink(os.path.join(lib, ".youtify")), "2 second start: same folder, nothing moved")

# 3. both hold files: new is used, old untouched
lib = library({**OLD, ".ametone/meta/b.json": b'{"track_id":"b"}'}); before = tree(lib)
legacy._done.clear(); used = legacy.lib_data(lib)
ok(used.endswith(".ametone") and tree(lib) == before, "3 both with files: uses .ametone, nothing touched")

# 4. an empty .ametone tree beside the old one: removed, then the move
lib = library(OLD); os.makedirs(os.path.join(lib, ".ametone", "meta")); before = tree(lib)
legacy._done.clear(); used = legacy.lib_data(lib)
after = {k.replace(".ametone", ".youtify", 1): v for k, v in tree(lib).items() if not k.startswith(".youtify/")}
ok(used.endswith(".ametone") and after == before, "4 empty new folder: replaced by the old one, files identical")

# 5. no permission to rename: keeps using the old folder, nothing touched
lib = library(OLD); before = tree(lib)
os.chmod(lib, stat.S_IRUSR | stat.S_IXUSR)
try:
    legacy._done.clear(); used = legacy.lib_data(lib)
    ok(used.endswith(".youtify"), "5 read-only library: keeps using .youtify")
finally:
    os.chmod(lib, stat.S_IRWXU)
ok(tree(lib) == before and not os.path.lexists(os.path.join(lib, ".ametone")), "5 read-only library: nothing touched")

# 6. new library: .ametone, nothing created here
lib = library({})
legacy._done.clear(); used = legacy.lib_data(lib)
ok(used.endswith(".ametone") and os.listdir(lib) == [], "6 new library: .ametone, nothing created")

for d in made:
    shutil.rmtree(d, ignore_errors=True)
print("ALL PASS" if not fails else f"{fails} FAILURE(S)")
sys.exit(1 if fails else 0)
