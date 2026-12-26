"""Another server's library: a track's original is there, so what Import asks about it is answered there, and a big file
added to the library goes there piece by piece.

Usage: python backend/tests/remote_edit_check.py   (ffmpeg; starts its own two servers, about 20 s)"""
import os
import socket
import subprocess
import sys
import tempfile
import time

import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bad = 0


def check(name: str, ok: bool, info="") -> None:
    global bad
    bad += not ok
    print(("PASS " if ok else "FAIL ") + name + (f"  [{info}]" if info and not ok else ""))


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def serve(port: int, **env) -> subprocess.Popen:
    e = {**os.environ, "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1", "AMETONE_NO_PLUGIN_UPDATE": "1", **env}
    for k in ("SAVE_DIRECTORY", "REMOTE_URLS"):
        if k not in env:
            e.pop(k, None)
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--port", str(port), "--host", "127.0.0.1"],
                         cwd=ROOT, env=e, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            httpx.get(f"http://127.0.0.1:{port}/config", timeout=1)
            return p
        except httpx.HTTPError:
            time.sleep(0.25)
    raise SystemExit("a server did not start")


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-remote-edit-")
    song = os.path.join(tmp, "song.mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=440:d=1,adelay=1000,apad=whole_dur=12",
                    "-metadata", "title=Song", "-metadata", "artist=Someone", song], check=True)
    owner, relay = free_port(), free_port()
    O, R = f"http://127.0.0.1:{owner}", f"http://127.0.0.1:{relay}"
    dirs = {n: os.path.join(tmp, n) for n in ("music", "owner", "relay")}
    for d in dirs.values():
        os.makedirs(d)
    procs = [serve(owner, SAVE_DIRECTORY=dirs["music"], CACHE_DIRECTORY=dirs["owner"], LIBRARY_WRITE_DELAY="0")]
    try:
        with open(song, "rb") as f:
            r = httpx.post(O + "/library/import", files={"files": ("song.mp3", f)}, timeout=60)
        check("a song is in the server's library", r.status_code == 200, r.text[:200])
        procs.append(serve(relay, REMOTE_URLS=O, CACHE_DIRECTORY=dirs["relay"]))
        c = httpx.Client(base_url=R, headers={"Referer": R + "/"}, timeout=60)
        track = c.get("/library").json()["items"][0]
        src = c.post(f"/library/{track['id']}/edit-source").json()
        q = {"source_id": src["video_id"]}
        fx = {**q, "fx": '{"bass": 3}'}

        r = c.get("/preview/info", params=fx)
        check("the preview opens", r.status_code == 200 and r.json()["seconds"] > 11, f"{r.status_code} {r.text[:120]}")
        r = c.get("/preview/segment", params={**fx, "i": 0, "start": 0, "end": 12})
        check("it plays", r.status_code == 200 and r.content[:4] == b"fLaC", f"{r.status_code} {r.text[:120]}")
        r = c.get("/preview/segment", params={**fx, "i": 99})
        check("past its end is said as such", r.status_code == 416, r.status_code)
        r = c.post("/preview/focus", params=fx)
        check("the mix being heard is told", r.status_code == 200, r.status_code)
        r = c.get("/preview/envelope", params=q)
        check("its loudness bars are there", r.status_code == 200 and len(r.json()["db"]) > 200, f"{r.status_code} {r.text[:120]}")
        r = c.get("/silence-info", params=q)
        check("Trim finds the silence at its start", 0.8 < r.json().get("leading_silence", 0) < 1.2, r.text[:160])

        with open(song, "rb") as f:
            up = c.post("/upload", files={"file": ("other.mp3", f)}).json()
        own = {"source_id": up["video_id"], "fx": "{}"}
        check("a file opened here is not on the server", httpx.get(O + "/preview/info", params=own).status_code == 404)
        check("its preview is still made here", c.get("/preview/info", params=own).status_code == 200)
        r = c.get("/preview/info", params={"source_id": "../x", "fx": "{}"})
        check("an id that is none is refused", r.status_code == 400, r.status_code)
        other = os.path.join(tmp, "big.mp3")
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=600:d=9", "-metadata", "title=Big", other], check=True)
        with open(other, "rb") as f:
            big = f.read()
        a = c.post("/uploads", params={"library": 1}, json={"name": "Big.mp3", "size": len(big)}).json()
        half = len(big) // 2
        for at, part in ((0, big[:half]), (half, big[half:])):
            r = c.put(f"/uploads/{a['id']}", params={"offset": at, "library": 1}, content=part)
        r = c.post("/library/import", files={"staged": (None, a["id"]), "later": (None, "true")})
        names = [t["rel_path"] for t in httpx.get(O + "/library").json()["items"]]
        check("a big file sent in pieces arrives in the server's library", r.status_code == 200 and len(names) == 2, f"{r.status_code} {r.text[:160]} {names}")
        procs[0].terminate()
        procs[0].wait(15)
        r = c.get("/preview/info", params=fx)
        check("with the server away it says so", r.status_code == 503, f"{r.status_code} {r.text[:120]}")
    finally:
        for p in procs:
            p.terminate()
        for p in procs:
            p.wait(15)
    print("ALL PASSED" if not bad else f"{bad} FAILED")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
