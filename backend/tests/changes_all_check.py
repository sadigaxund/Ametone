"""Every change of one's own waits while the server is away (SRV-40, kind "request" on POST /changes): pins, Looks,
playlists (a new one with the device's id, renamed, ordered, deleted), a Shared list's own changes, Move to Trash and
Restore, Move to Unresolved and Resolve. Each is made through its own route with the sender's sign-in (a listener is
refused), taken once, and nothing else and no picture is let through.

Usage (own throwaway server): python backend/tests/changes_all_check.py   (ffmpeg; about 10 s)"""
import os
import socket
import subprocess
import sys
import tempfile
import time
import uuid

import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-changes-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    for n, hz in (("one", 440), ("two", 660)):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", f"sine=frequency={hz}:duration=2", os.path.join(lib, f"{n}.mp3")], check=True)
    port = (lambda s: (s.bind(("127.0.0.1", 0)), s.getsockname()[1], s.close())[1])(socket.socket())
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_SETUP_CODE": "TEST2345", "LIBRARY_WRITE_DELAY": "0"}
    env.pop("AMETONE_AUTH", None)
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    a, b = httpx.Client(base_url=base, timeout=30), httpx.Client(base_url=base, timeout=30)
    n = iter(range(1, 10_000))

    def send(client, *changes):
        body = {"now": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "reply": True,
                "changes": [{"id": c.pop("id", f"c{next(n)}-{uuid.uuid4().hex[:6]}"), "at": None, "kind": "request", **c} for c in changes]}
        r = client.post("/changes", json=body)
        r.raise_for_status()
        return r.json()["results"]

    try:
        for _ in range(60):
            try:
                a.get("/config")
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        a.post("/auth/setup", json={"name": "ann", "password": "password-ann", "code": "TEST-2345"}).raise_for_status()
        a.post("/auth/users", json={"name": "lee", "password": "password-lee", "role": "listener"}).raise_for_status()
        b.post("/auth/login", json={"name": "lee", "password": "password-lee"}).raise_for_status()
        a.post("/library/discover").raise_for_status()
        items = a.get("/library").json()["items"]
        t1, t2 = (it["track_id"] for it in items[:2])

        r = send(a, {"method": "PUT", "path": "/pins", "body": {"items": [{"field": "artist", "value": "Ann"}]}})
        check("pins", r[0]["status"] == 200 and a.get("/pins").json()["items"][0]["value"] == "Ann", r)
        r = send(a, {"method": "PUT", "path": "/fx-presets", "body": {"eq": [{"name": "Mine", "bands": [1, 0, 0, 0, 0]}], "looks": []}})
        check("Looks and EQ profiles", r[0]["status"] == 200 and a.get("/fx-presets").json()["eq"][0]["name"] == "Mine", r)

        pid = uuid.uuid4().hex[:12]
        made = {"id": "made-1", "method": "POST", "path": "/playlists", "body": {"id": pid, "name": "Away List"}}
        r = send(a, dict(made), {"kind": "playlist-add", "playlist": pid, "track": t1}, {"kind": "playlist-add", "playlist": pid, "track": t2})
        got = a.get(f"/playlists/{pid}").json()
        check("a new playlist keeps the device's id, and tracks added to it land", r[0]["status"] == 200 and got.get("track_ids") == [t1, t2], (r, got))
        send(a, dict(made))
        again = a.post("/playlists", json={"id": pid, "name": "Away List"}).json()
        check("sent again, it is the same playlist", sum(p["name"] == "Away List" for p in a.get("/playlists").json()["items"]) == 1 and again["id"] == pid)
        r = send(a, {"method": "PATCH", "path": f"/playlists/{pid}", "body": {"name": "Renamed"}})
        check("rename", r[0]["status"] == 200 and a.get(f"/playlists/{pid}").json()["name"] == "Renamed", r)
        other = a.post("/playlists", json={"name": "Other"}).json()["id"]
        r = send(a, {"method": "POST", "path": "/playlists/reorder", "body": {"ids": [other, pid]}})
        order = [p["id"] for p in sorted(a.get("/playlists").json()["items"], key=lambda p: p["position"])]
        check("the sidebar's order", r[0]["status"] == 200 and order.index(other) < order.index(pid), order)

        sh = a.post("/shares", json={"kind": "favorites", "ref": "", "title": "Mine", "duration": "24h"}).json()
        r = send(a, {"method": "PATCH", "path": f"/shares/{sh['token']}", "body": {"title": "Away Title", "add": [t1]}})
        mine = next(s for s in a.get("/shares").json()["shares"] if s["token"] == sh["token"])
        check("a Shared list's own changes", r[0]["status"] == 200 and mine["title"] == "Away Title" and t1 in mine["track_ids"], r)

        r = send(a, {"method": "POST", "path": "/library/set-aside", "body": {"ids": [999]}, "tracks": [t2]})
        aside = r[0]["status"] == 200 and r[0]["answer"]["ids"] and r[0]["answer"]["ids"] != [999]
        r2 = send(a, {"method": "POST", "path": "/library/resolve", "body": {"ids": []}, "tracks": [t2]})
        check("Move to Unresolved and Resolve, by the track's id", aside and r2[0]["status"] == 200 and r2[0]["answer"]["resolved"] == 1, (r, r2))

        r = send(b, {"method": "DELETE", "path": "/library/{id}", "track": t1})
        check("a listener cannot delete through it", r[0]["status"] == 403, r)
        r = send(a, {"method": "DELETE", "path": "/library/{id}", "track": t1})
        gone = all(it["track_id"] != t1 for it in a.get("/library").json()["items"])
        r2 = send(a, {"method": "POST", "path": f"/library/trash/{t1}/restore"})
        back = any(it["track_id"] == t1 for it in a.get("/library").json()["items"])
        check("Move to Trash and Restore", r[0]["status"] == 200 and gone and r2[0]["status"] == 200 and back, (r, r2))

        r = send(a, {"method": "DELETE", "path": f"/playlists/{pid}"})
        check("delete a playlist", r[0]["status"] == 200 and a.get(f"/playlists/{pid}").status_code == 404, r)

        r = send(a, {"method": "PATCH", "path": "/settings", "body": {"preview_cache_gb": 3}},
                 {"method": "PATCH", "path": f"/playlists/{other}", "body": {"cover_base64": "AAAA"}},
                 {"method": "POST", "path": "/changes", "body": {"changes": []}})
        check("settings, pictures and anything else are refused", [x["status"] for x in r] == [422, 422, 422], r)
        r = send(a, {"method": "DELETE", "path": "/library/{id}", "track": "nothing-here"})
        check("a track that is not here", r[0]["status"] == 404, r)
    finally:
        srv.terminate()
        srv.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
