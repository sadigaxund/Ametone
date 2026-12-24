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
# The device vanished while it played: no stop message, no reports.
d = playback._seen(r, "phone", "Phone")
d["reported"] = clock[0]
r.state["active"] = "phone"
playback._apply(r, {"playing": True, "position": 100})
clock[0] += playback.GONE_S + 1
check("vanished: not answering after its tries to come back", not playback._online(r, "phone"))
playback._tick(r)
check("but still listed", "phone" in r.devices and r.state["active"] == "phone")
clock[0] += playback.STALE_S
check("an hour later its music is stale", playback.snapshot(r)["stale"])
playback._tick(r)
check("and the device is forgotten, its music stands still", "phone" not in r.devices and r.state["active"] is None and not r.state["playing"] and r.state["position"] == 100)
# Connected, but no report while it should play: three missed ones.
d = playback._seen(r, "tv", "TV")
d.update(streams=1, reported=clock[0])
r.state["active"] = "tv"
playback._apply(r, {"playing": True, "position": 5})
clock[0] += 44
check("two missed reports: still there", playback._online(r, "tv"))
clock[0] += 2
check("three: not answering", not playback._online(r, "tv"))
print(f"{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
