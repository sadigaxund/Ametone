"""
Changes made while the server was away (SRV-40, docs/plan.md 9b): the last edit wins per detail and the value that
lost is kept, the latest Favorite change wins, POST /changes answers each change on its own and takes none twice, a
wrong device clock is corrected, an app without times merges as before, a listen sent twice counts once.

Starts its own server on a throwaway library; nothing of yours is touched.
Usage: python backend/tests/offline_merge_check.py   (project venv, ffmpeg; about 10 s)
"""
import datetime
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time

import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


def main() -> int:
    from mutagen.id3 import ID3, TALB, TIT2, TPE1
    tmp = tempfile.mkdtemp(prefix="ametone-merge-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    mp3 = os.path.join(lib, "song.mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=2", mp3], check=True)
    t = ID3()
    t.add(TIT2(encoding=3, text="Song"))
    t.add(TPE1(encoding=3, text="Ann"))
    t.add(TALB(encoding=3, text="First"))
    t.save(mp3)
    port = (lambda s: (s.bind(("127.0.0.1", 0)), s.getsockname()[1], s.close())[1])(socket.socket())
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_AUTH": "off", "LIBRARY_WRITE_DELAY": "0"}
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    try:
        for _ in range(60):
            try:
                c.get("/config")
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        c.post("/library/discover")
        item = c.get("/library").json()["items"][0]
        tid = item["id"]
        base = {"title": "Song", "artists": ["Ann"], "albums": ["First"], "genres": [], "year": None,
                "custom_tags": [{"key": "Mood", "value": "Calm"}, {"key": "Key", "value": "C"}]}
        c.patch(f"/library/{tid}", json={"custom_tags": base["custom_tags"]})

        # Meanwhile on the server: the artist, the album and Key change.
        c.patch(f"/library/{tid}", json={"artists": ["Ann", "Bo"], "albums": ["Server Album"],
                                          "custom_tags": [{"key": "Mood", "value": "Calm"}, {"key": "Key", "value": "D"}]})
        # The phone, from `base`: a new title (only it changed that), a different album (both changed it), the same
        # artist as before (it did not change that), Mood changed (only it), Key changed (both).
        offline = {"title": "Song (Live)", "artists": ["Ann"], "albums": ["Phone Album"], "genres": [], "year": None,
                   "custom_tags": [{"key": "Mood", "value": "Bright"}, {"key": "Key", "value": "E"}], "base": base}
        r = c.patch(f"/library/{tid}", json=offline).json()
        now = c.get(f"/library/{tid}").json()
        check("a field only the phone changed is applied", now["title"] == "Song (Live)", now["title"])
        check("a field the phone left alone keeps the server's change", sorted(now["artists"]) == ["Ann", "Bo"], now["artists"])
        check("a field both changed keeps the server's value", now["albums"] == ["Server Album"], now["albums"])
        check("and is reported", "albums" in r.get("kept_server", []), r.get("kept_server"))
        cf = now.get("custom_fields") or {}
        check("custom tags per key: only the phone's change applied, the clash kept", cf.get("Mood") == "Bright" and cf.get("Key") == "D", cf)
        check("the custom clash is reported", "custom:Key" in r.get("kept_server", []), r.get("kept_server"))

        # Favorites: the latest change wins.
        past = (datetime.datetime.now(datetime.UTC) - datetime.timedelta(hours=1)).isoformat()
        c.patch(f"/library/{tid}/favorite", json={"favorite": True})
        r = c.patch(f"/library/{tid}/favorite", json={"favorite": False, "at": past}).json()
        fav = bool(c.get(f"/library/{tid}").json()["favorite"])
        check("an older offline Favorite change is ignored", fav and r.get("kept_server"), (fav, r))
        future = (datetime.datetime.now(datetime.UTC) + datetime.timedelta(seconds=5)).isoformat()
        c.patch(f"/library/{tid}/favorite", json={"favorite": False, "at": future})
        check("a newer offline Favorite change applies", not c.get(f"/library/{tid}").json()["favorite"])

        # ---- With times (POST /changes): the last edit wins per detail.
        now_utc = lambda **k: (datetime.datetime.now(datetime.UTC) - datetime.timedelta(**k)).isoformat()  # noqa: E731
        key = item["track_id"]
        send = lambda *changes, now=None: c.post("/changes", json={"now": now or now_utc(), "changes": list(changes), "reply": True})  # noqa: E731
        sc = lambda: json.load(open(os.path.join(lib, ".ametone", "meta", f"{key}.json")))  # noqa: E731
        now = c.get(f"/library/{tid}").json()
        start = {"title": now["title"], "albums": now["albums"], "year": now["year"],
                 "custom_tags": [{"key": k, "value": v} for k, v in now["custom_fields"].items()]}
        edit = lambda i, at, **v: {"id": i, "kind": "edit", "track": key, "at": at, "base": start, "set": {**start, **v}}  # noqa: E731
        c.patch(f"/library/{tid}", json={"title": "Server Title"})  # changed here, just now
        r = send(edit("e1", now_utc(hours=2), title="Older Phone Title", year="1999"))
        got = c.get(f"/library/{tid}").json()
        check("an older edit loses to a later one on the server", got["title"] == "Server Title", got["title"])
        check("its other detail is applied", str(got["year"]) == "1999", got["year"])
        check("the value that lost is kept with the track", [x["value"] for x in sc().get("lost", {}).get("title", [])] == ["Older Phone Title"], sc().get("lost"))
        time.sleep(0.05)
        r = send(edit("e2", now_utc(), title="Later Phone Title"))
        got = c.get(f"/library/{tid}").json()
        check("a later edit wins over the server's", got["title"] == "Later Phone Title", (got["title"], r.json()))
        check("and the server's value is kept", [x["value"] for x in sc()["lost"]["title"]] == ["Older Phone Title", "Server Title"], sc().get("lost"))
        check("a detail left alone keeps its value", str(got["year"]) == "1999", got["year"])
        r = send(edit("e2", now_utc(), title="Again"))
        check("a change sent twice is answered as done and not made again", r.json()["results"][0].get("repeated") and c.get(f"/library/{tid}").json()["title"] == "Later Phone Title", r.text)

        # A device whose clock is a day ahead: its older edit stays older.
        ahead = now_utc(days=-1)
        c.patch(f"/library/{tid}", json={"title": "Server Again"})
        send(edit("e3", (datetime.datetime.now(datetime.UTC) + datetime.timedelta(hours=23)).isoformat(), title="Clock Ahead"), now=ahead)
        check("a device's clock that is off is corrected", c.get(f"/library/{tid}").json()["title"] == "Server Again", c.get(f"/library/{tid}").json()["title"])

        # Plays: each counts, at its own time.
        before = c.get(f"/library/{tid}").json()["play_count"]
        r = send({"id": "p1", "kind": "played", "track": key, "at": now_utc(days=3)}, {"id": "p2", "kind": "played", "track": key, "at": now_utc(days=2)},
                 {"id": "p1", "kind": "played", "track": key, "at": now_utc(days=3)})
        got = c.get(f"/library/{tid}").json()
        check("two plays and one repeated count as two", got["play_count"] == before + 2, (before, got["play_count"]))
        check("Last Played is when it was played", got["last_played"][:10] == now_utc(days=2)[:10], got["last_played"])
        c.post(f"/library/{tid}/played")
        send({"id": "p3", "kind": "played", "track": key, "at": now_utc(days=1)})
        check("an earlier play does not move Last Played back", c.get(f"/library/{tid}").json()["last_played"][:10] == now_utc()[:10])

        # Favorites keep when they were pressed: a third device's change from in between wins.
        send({"id": "f1", "kind": "favorite", "track": key, "favorite": True, "at": now_utc(hours=-0)})
        time.sleep(0.05)
        send({"id": "f2", "kind": "favorite", "track": key, "favorite": False, "at": now_utc()})
        c.patch(f"/library/{tid}/favorite", json={"favorite": True})
        sid = sc()
        check("a Favorite keeps the time it was pressed", "favorite_at" in sid, sid.get("favorite_at"))
        send({"id": "f3", "kind": "favorite", "track": key, "favorite": False, "at": now_utc(minutes=5)})
        check("an older Favorite change is ignored", bool(c.get(f"/library/{tid}").json()["favorite"]))

        # Playlists, and changes that cannot be made: each answered on its own.
        pl = c.post("/playlists", json={"name": "List"}).json()["id"]
        r = send({"id": "l1", "kind": "playlist-add", "playlist": pl, "track": key, "at": now_utc()},
                 {"id": "g1", "kind": "favorite", "track": "gone", "favorite": True, "at": now_utc()},
                 {"id": "g2", "kind": "playlist-add", "playlist": "gone", "track": key, "at": now_utc()},
                 {"id": "g3", "kind": "nonsense"},
                 {"id": "l2", "kind": "playlist-add", "playlist": pl, "track": key, "at": now_utc()}).json()["results"]
        check("each change has its own answer", [x["status"] for x in r] == [200, 404, 404, 422, 200], r)
        check("the rest of the package is applied", c.get(f"/playlists/{pl}").json()["track_ids"] == [key])
        check("more than 100 are refused", send(*[{"id": f"x{i}", "kind": "played", "track": key} for i in range(101)]).status_code == 422)

        # A listen sent twice (the answer was lost) counts once.
        body = {"id": "listen-1", "at": datetime.datetime.now(datetime.UTC).isoformat(), "track_id": item["track_id"],
                "seconds": 30, "played": True, "finished": False, "skipped": False, "source": "library"}
        c.post("/stats/listen", json=body)
        c.post("/stats/listen", json=body)
        secs = (c.get("/library").json()["items"][0].get("listened") or 0)
        check("a repeated listen counts once", secs == 30, secs)
    finally:
        srv.terminate()
        srv.wait(10)
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
