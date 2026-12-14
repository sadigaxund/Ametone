"""
A "once" share link is used up by its first play, not its first open (owner, 2026-12-07: chat apps open a link to
show a preview before the person it was sent to does).

Starts its own server on a throwaway folder (needs ffmpeg); your library and server are not touched.
Usage: python backend/tests/share_once_check.py
"""
import json
import os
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
    tmp = tempfile.mkdtemp(prefix="ametone-once-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    mp3 = os.path.join(tmp, "a.mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=f=440:d=3", mp3], check=True)
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1"}
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    owner = httpx.Client(base_url=base, timeout=30)
    try:
        for _ in range(60):
            try:
                owner.get("/config", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        meta = {"video_id": "tone1", "filename_base": "Tone - Tester", "meta": {"title": "Tone", "artist": "Tester"}}
        owner.post("/library/upload", data={"meta": json.dumps(meta)}, files={"audio": ("a.mp3", open(mp3, "rb"))}).raise_for_status()
        item = owner.get("/library").json()["items"][0]
        sh = owner.post("/shares", json={"kind": "track", "ref": item["track_id"], "duration": "once"}).json()
        t, aid = sh["token"], item["id"]
        bot, friend, other = (httpx.Client(base_url=base, timeout=30) for _ in range(3))
        check("a chat app's preview opens the page", bot.get(f"/share/{t}/").status_code == 200)
        check("the friend opens it after the preview", friend.get(f"/share/{t}/").status_code == 200)
        check("the friend plays it", friend.get(f"/share/{t}/api/audio/{aid}").status_code == 200)
        check("the friend plays it again", friend.get(f"/share/{t}/api/audio/{aid}").status_code == 200)
        other.get(f"/share/{t}/")
        check("someone else cannot play it after that", other.get(f"/share/{t}/api/audio/{aid}").status_code == 404)

        # The apps (another address, no cookie): the device's id in X-Ametone-Guest, or ?g= on audio (SHR-12).
        sh2 = owner.post("/shares", json={"kind": "track", "ref": item["track_id"], "duration": "once"}).json()
        t2 = sh2["token"]
        app = httpx.Client(base_url=base, timeout=30, headers={"X-Ametone-Guest": "phoneAAAAAAAA1"})
        app2 = httpx.Client(base_url=base, timeout=30, headers={"X-Ametone-Guest": "phoneBBBBBBBB2"})
        check("the app opens a link", app.post(f"/share/{t2}/api/open").status_code == 200)
        opens = owner.get("/shares").json()
        mine = next((x for x in (opens if isinstance(opens, list) else opens.get("shares", [])) if x.get("token") == t2), {})
        check("the open is counted", (mine.get("stats") or mine).get("opens", 0) >= 1, mine)
        check("the app plays it with ?g=", httpx.get(f"{base}/share/{t2}/api/audio/{aid}?g=phoneAAAAAAAA1").status_code == 200)
        check("the app plays it again with the header", app.get(f"/share/{t2}/api/audio/{aid}").status_code == 200)
        check("another device cannot play it", app2.get(f"/share/{t2}/api/audio/{aid}").status_code == 404)
        check("another device cannot open it", app2.post(f"/share/{t2}/api/open").status_code == 404)
        check("a malformed id counts as nobody", httpx.get(f"{base}/share/{t2}/api/audio/{aid}?g=x").status_code == 404)
        sh3 = owner.post("/shares", json={"kind": "track", "ref": item["track_id"], "duration": "24h"}).json()
        app.post(f"/share/{sh3['token']}/api/open")
        r = app.post(f"/share/{sh3['token']}/api/heart", json={"track_id": item["track_id"], "on": True}).json()
        check("the app's heart is its own", r.get("mine", {}).get(item["track_id"]) or r.get("mine"), r)
        info = app.get(f"/share/{sh3['token']}/api/info").json()
        check("info knows the app's hearts", bool(info.get("mine")), info.get("mine"))
        pre = httpx.options(f"{base}/share/{sh3['token']}/api/info", headers={"Origin": "https://localhost", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "x-ametone-guest"})
        check("another address may send the header", pre.status_code == 200 and "x-ametone-guest" in pre.headers.get("access-control-allow-headers", "").lower(), pre.headers)
        check("an unknown link answers 404 to open", app.post("/share/nope12345678/api/open").status_code == 404)
    finally:
        srv.terminate(); srv.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
