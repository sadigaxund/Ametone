"""
Changes made while the server was away (docs/plan.md 9b): tag edits merged per field, the latest Favorite change wins,
a listen sent twice counts once.

Starts its own server on a throwaway library; nothing of yours is touched.
Usage: python backend/tests/offline_merge_check.py   (project venv, ffmpeg; about 10 s)
"""
import datetime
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
