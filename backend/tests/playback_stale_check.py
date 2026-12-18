"""Shared playback: a room where nothing played for STALE_S says `stale`, so a device that opens keeps its own track.

Usage: python backend/tests/playback_stale_check.py"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ametone import playback  # noqa: E402

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


clock = [1_000_000.0]
playback._now = lambda: clock[0]
r = playback.Room()
check("an empty room is not stale", not playback.snapshot(r)["stale"])
playback._apply(r, {"track_id": "t1", "playing": True, "position": 10})
check("a playing room is not stale", not playback.snapshot(r)["stale"])
clock[0] += 600
playback._apply(r, {"playing": False, "position": 600})
clock[0] += playback.STALE_S - 60
check("paused for less than STALE_S: not stale", not playback.snapshot(r)["stale"])
clock[0] += 120
check("paused for longer: stale", playback.snapshot(r)["stale"])
playback._apply(r, {"playing": True, "position": 600})
check("playing again: not stale", not playback.snapshot(r)["stale"])
print(f"{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
