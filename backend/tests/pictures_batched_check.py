"""
Pictures next to the library (playlist, share link, account and Browse pictures) wait with the other batched library
writes (spec SRV-06): served at once from the cache, written to the music disk with the next batch, kept across a
restart.

Starts its own server on a throwaway folder; your library and server are not touched.
Usage: python backend/tests/pictures_batched_check.py
"""
import base64
import io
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


def serve(lib, cache):
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1", "LIBRARY_WRITE_DELAY": "15"}
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                         env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    for _ in range(60):
        try:
            c.get("/config", timeout=1)
            break
        except httpx.HTTPError:
            time.sleep(0.5)
    return p, c


def main() -> int:
    from PIL import Image
    buf = io.BytesIO(); Image.new("RGB", (64, 64), (30, 160, 90)).save(buf, "JPEG")
    pic = base64.b64encode(buf.getvalue()).decode()
    tmp = tempfile.mkdtemp(prefix="ametone-pics-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    data = os.path.join(lib, ".ametone")
    p, c = serve(lib, cache)
    try:
        pl = c.post("/playlists", json={"name": "Pics", "cover_base64": pic}).json()["id"]
        c.put("/facets/artist/Tester/cover", json={"cover_base64": pic}).raise_for_status()
        sh = c.post("/shares", json={"kind": "playlist", "ref": pl, "duration": "7d"}).json()["token"]
        c.put(f"/shares/{sh}/image", json={"cover_base64": pic})
        files = [os.path.join(data, "playlists", f"{pl}.jpg")]
        check("the playlist picture is not on the music disk yet", not os.path.exists(files[0]))
        check("but it is served", c.get(f"/playlists/{pl}/cover").status_code == 200)
        check("so is the Browse picture", c.get("/facets/artist/Tester/cover").status_code == 200)
        check("and the link's picture", c.get(f"/share/{sh}/api/playlist-cover").status_code == 200)
    finally:
        p.kill(); p.wait(10)  # killed: nothing written at stop, so the waiting pictures must come back from the journal
    p, c = serve(lib, cache)
    try:
        check("after a crash and restart it is all there", c.get(f"/playlists/{pl}/cover").status_code == 200 and c.get("/facets/artist/Tester/cover").status_code == 200)
        c.post("/library/write-now")
        check("written to the music disk with the batch", os.path.exists(files[0]))
        check("Browse picture too", any(f.endswith(".jpg") for f in os.listdir(os.path.join(data, "facets", "artist"))))
        c.patch(f"/playlists/{pl}", json={"cover_base64": None})
        c.post("/library/write-now")
        check("removing a picture removes the file", not os.path.exists(files[0]) and c.get(f"/playlists/{pl}/cover").status_code == 404)
    finally:
        p.terminate(); p.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
