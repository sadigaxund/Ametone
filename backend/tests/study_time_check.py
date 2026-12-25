"""The time studied (STA-27): per account, added up over its devices, sent twice counts once, kept over a restart.

Usage: python backend/tests/study_time_check.py   (own throwaway folder, no server)"""
import os, sys, tempfile
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
tmp = tempfile.mkdtemp(prefix="ametone-study-")
lib = os.path.join(tmp, "music")
os.makedirs(lib)
os.environ.update(SAVE_DIRECTORY=lib, CACHE_DIRECTORY=os.path.join(tmp, "cache"), LIBRARY_WRITE_DELAY="0")
from ametone import accounts, auth, stats, writeback  # noqa: E402

failed = 0


def check(ok, what, detail=""):
    global failed
    failed += not ok
    print(("ok   " if ok else "FAIL ") + what + ("" if ok else f"  ({detail})"))


stats.init(lib, lambda: [])
today = datetime.now().strftime("%Y-%m-%d")
day = lambda s, r=1, h="9": {today: {"s": s, "r": r, "h": {h: s}}}  # noqa: E731
check(stats.record_study("phone", day(1500)) == {}, "a first device has no others")
check(stats.record_study("pc", {}) == day(1500), "another device gets its time")
stats.record_study("phone", day(1500))
check(stats.record_study("pc", {})[today]["s"] == 1500, "the same day sent again counts once")
stats.record_study("phone", day(3000, 2))
stats.record_study("phone", day(600, 1))
check(stats.record_study("pc", day(900))[today] == {"s": 3000, "r": 2, "h": {"9": 3000}}, "a later total takes its place, a lower one does not")
check(stats.record_study("tv", {})[today]["s"] == 3900, "two devices are added up")
future = (datetime.now() + timedelta(days=9)).strftime("%Y-%m-%d")
for bad in ({"not-a-day": {"s": 5}}, {future: {"s": 5}}, {today: "x"}, {today: {"s": "NaN", "h": {"99": 4, "a": 1}}}, {today: {"s": float("inf")}}, []):
    stats.record_study("bad", bad)
o = stats.record_study("", day(50))
check(o[today]["s"] == 3900 and list(o) == [today], "what makes no sense is left out, and so is a device without a name", o)

auth.enabled, auth.primary = lambda: True, lambda: "a1"
who = accounts.set_current("b2")
check(stats.record_study("phone", day(60)) == {}, "another account sees none of it")
accounts.reset(who)
who = accounts.set_current("a1")
check(stats.record_study("new", {})[today]["s"] == 3900, "and changes none of it")
stats.flush()
writeback.flush()
stats._data.clear()
stats.init(lib, lambda: [])
check(stats.record_study("new", {})[today]["s"] == 3900, "read again after a restart")
accounts.reset(who)
sys.exit(1 if failed else 0)
