"""Shared playback with two fake devices on live event streams.

Usage: python backend/tests/playback_check.py <library owner url>   (about 40 s)"""
import json
import sys
import threading
import time

import httpx

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8785").rstrip("/")
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


class Device:
    """Follows /playback/events in a thread and keeps the latest state."""

    def __init__(self, dev_id, name, kind):
        self.id, self.state, self.events, self.pings = dev_id, None, 0, 0
        self._stop = threading.Event()
        self._client = httpx.Client(timeout=httpx.Timeout(5.0, read=30.0))
        self._t = threading.Thread(target=self._run, args=(name, kind), daemon=True)
        self._t.start()

    def _run(self, name, kind):
        with self._client.stream("GET", f"{BASE}/playback/events", params={"device": self.id, "name": name, "kind": kind}) as r:
            kind_of = ""
            for line in r.iter_lines():
                if self._stop.is_set():
                    break
                if line.startswith("event: "):
                    kind_of = line[7:]
                    self.pings += kind_of == "ping"
                if line.startswith("data: ") and kind_of == "state":
                    self.state = json.loads(line[6:])
                    self.events += 1

    def wait(self, pred, timeout=10.0):
        t0 = time.time()
        while time.time() - t0 < timeout:
            if self.state and pred(self.state):
                return True
            time.sleep(0.05)
        return False

    def post(self, path, **body):
        return httpx.post(f"{BASE}/playback/{path}", json={"device": self.id, **body}, timeout=10)

    def close(self):
        self._stop.set()
        self._client.close()


A = Device("check-a", "Check Desktop", "desktop")
check("A gets the state on connect", A.wait(lambda s: "version" in s))
B = Device("check-b", "Check Phone", "phone")
check("the connection starts with a ping the page can hear", A.pings >= 1 or A.wait(lambda s: A.pings >= 1))
check("A sees B join", A.wait(lambda s: any(d["id"] == "check-b" for d in s["devices"])))

# A takes over and plays
v = A.state["version"]
r = A.post("take", version=v)
check("take accepted", r.status_code == 200 and r.json()["incoming"]["device"] == "check-a", r.text[:200])
check("B sees A incoming", B.wait(lambda s: (s.get("incoming") or {}).get("device") == "check-a"))
lst = ["t1", "t2", "t3"]
r = A.post("started", track_id="t1", pos=0, order=[0, 1, 2], list=lst, playing=True, position=12.0, duration=200.0, label="Check")
check("started makes A active", r.status_code == 200 and r.json()["active"] == "check-a", r.text[:200])
check("B sees A active and playing t1", B.wait(lambda s: s["active"] == "check-a" and s["track_id"] == "t1" and s["playing"]))
lv = B.state["list_version"]
got = httpx.get(f"{BASE}/playback/list", timeout=10).json()
check("play list fetched by version", got["list"] == lst and got["list_version"] == lv, json.dumps(got))

# reports
r = A.post("report", position=30.0, playing=True)
check("B sees A's report", r.status_code == 200 and B.wait(lambda s: s["position"] == 30.0))
r = B.post("report", position=99.0)
check("a report from a device that is not active is refused (409)", r.status_code == 409)

# when Play was last pressed
t = time.time()
check("started without a time of its press counts as pressed now", abs(A.state["pressed"] - t) < 5, A.state.get("pressed"))
A.post("report", position=31.0, playing=True, pressed=t - 100)
check("a report carries the press", B.wait(lambda s: abs(s["pressed"] - (t - 100)) < 0.01))
A.post("report", position=31.0, playing=True, pressed=t + 9999)
check("a press in the future counts as now", B.wait(lambda s: t - 1 < s["pressed"] <= time.time()))

# stale take refused, current take hands over
r = B.post("take", version=B.state["version"] - 1)
check("take with an old version is refused (409)", r.status_code == 409)
r = B.post("take", version=B.state["version"])
check("B takes over", r.status_code == 200 and A.wait(lambda s: (s.get("incoming") or {}).get("device") == "check-b"))
check("A still active while B prepares (no silence)", A.state["active"] == "check-a")
r = B.post("started", playing=True, position=31.5)
check("B active, A sees it (A stops)", r.status_code == 200 and A.wait(lambda s: s["active"] == "check-b" and s["incoming"] is None))
r = A.post("started", playing=True)
check("a late 'started' from a device not incoming is refused", r.status_code == 409)

# a handover that never starts keeps the music where it is
r = A.post("take", version=A.state["version"])
t0 = time.time()
ok = B.wait(lambda s: s["incoming"] is None and s["active"] == "check-b" and time.time() - t0 > 1, timeout=12)
check(f"no 'started' within 8 s: B keeps playing ({time.time() - t0:.1f} s)", ok and time.time() - t0 >= 7.5)

# cancel
r = A.post("take", version=A.state["version"])
r = A.post("cancel")
check("cancel clears the incoming mark", r.status_code == 200 and r.json()["incoming"] is None and r.json()["active"] == "check-b")
B.wait(lambda s, v=r.json()["version"]: s["version"] == v)  # B acts on what it has seen: let the cancel reach it

# transfer: A asks B... B is active; B asks A to take over, A sees the request and takes
r = B.post("transfer", target="check-a", version=B.state["version"])
check("transfer marks the asked device", r.status_code == 200 and A.wait(lambda s: (s.get("ask") or {}).get("device") == "check-a"), f"{r.status_code}")
r = A.post("take", version=A.state["version"])
check("the asked device's take clears the request", r.status_code == 200 and r.json()["ask"] is None)
r = A.post("started", playing=True, position=33.0)
check("the music moved to the asked device", r.status_code == 200 and B.wait(lambda s: s["active"] == "check-a"))
r = B.post("take", version=B.state["version"]); B.post("started", playing=True, position=34.0)

# the active device stops reporting while it plays: shown as not answering
B.post("report", playing=True, position=40.0)
early = A.wait(lambda s: not next(d for d in s["devices"] if d["id"] == "check-b")["online"], timeout=25)
check("an active device silent for 25 s still counts as answering (it reports every 15 s)", not early)
ok = A.wait(lambda s: not next(d for d in s["devices"] if d["id"] == "check-b")["online"], timeout=30)
check("one silent for 45 s shows as not answering", ok)
B.post("report", playing=True, position=60.0)
check("its next report brings it back", A.wait(lambda s: next(d for d in s["devices"] if d["id"] == "check-b")["online"]))

# close: the island swiped away on one device closes the player on all of them, and stays closed
B.post("report", playing=True, position=61.0, track_id="t-1", list=["t-1", "t-2"])
r = A.post("close")
check("close clears the track and marks it closed", r.status_code == 200 and r.json()["track_id"] is None and r.json()["closed"], r.text[:200])
check("the playing device hears it", B.wait(lambda s: s["track_id"] is None and s["closed"] and not s["playing"]))
C = Device("check-c", "Check Late", "phone")
check("a device that starts later sees it closed", C.wait(lambda s: s["closed"] and s["track_id"] is None))
B.post("report", playing=True, position=0.0, track_id="t-2")
check("playing again clears the mark", A.wait(lambda s: s["track_id"] == "t-2" and not s["closed"]))
C.close()

# a device with its own player: gone from the list, what it played stands still, no playback state for it
ok = httpx.stream("GET", f"{BASE}/playback/events", params={"device": "check-b", "alone": "1"}, timeout=httpx.Timeout(5.0, read=3.0))
with ok as r:
    lines = r.iter_lines()
    first = [next(lines), next(lines)]
    check("a device on its own gets a ping and no state", first[0] == "event: ping" and "now" in first[1], first)
    check("it leaves the list, and nobody plays", A.wait(lambda s: s["active"] is None and not s["playing"] and all(d["id"] != "check-b" for d in s["devices"])))
    check("the track it played stays", A.state["track_id"] == "t-2")
    A.post("take", version=A.state["version"]); A.post("started", playing=True, track_id="t-1")
    try:
        more = [x for x in lines if x]
    except httpx.ReadTimeout:
        more = []
    check("the others' playback does not reach it", more == [], more)

A.close()
B.close()
print(f"{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
