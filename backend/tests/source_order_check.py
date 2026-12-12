"""Import's sources in their order (IMP-72): the plugins that come with Ametone first, then the others as they were added.

    python backend/tests/source_order_check.py
"""
import os
import sys
import tempfile

os.environ["CACHE_DIRECTORY"] = tempfile.mkdtemp(prefix="ametone-order-")
os.environ.pop("AMETONE_PLUGINS", None)
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ametone import plugins, sources  # noqa: E402

failed = 0


def check(ok, what, got=None):
    global failed
    print(("PASS " if ok else "FAIL ") + what + ("" if ok else f"  ({got})"))
    failed += not ok


class Src:
    def __init__(self, sid, pkg):
        self.id = self.name = sid
        self._ametone_pkg = pkg


def ids():
    return [s["id"] for s in sources.describe()]


# The folder's order on purpose: the last added first, the built-in one in the middle.
for sid, pkg in (("later", "ametone_later"), ("environment", "from-env"), ("archive", "ametone-archive"), ("by-hand", "pip-made"), ("early", "ametone-early")):
    sources._sources[sid] = Src(sid, pkg)
st = {"specs": {"ametone-early": "x", "ametone-archive": "x", "ametone-later": "x"}, "disabled": []}
plugins.state = lambda: st
plugins.env_specs = lambda: {"from-env": "x"}
check(ids() == ["archive", "early", "later", "environment", "by-hand"], "built-in, then as added, then the environment's, then the rest", ids())
st["disabled"] = ["early"]
check(ids() == ["archive", "later", "environment", "by-hand"], "one turned off is left out", ids())
st["specs"] = {"ametone-later": "x"}
check(ids()[0] == "archive", "the built-in one stays first when added again later", ids())
print("failed" if failed else "all checks passed")
sys.exit(1 if failed else 0)
