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
    finally:
        srv.terminate(); srv.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
