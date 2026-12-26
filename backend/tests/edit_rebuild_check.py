"""A saved edit with new effects or a new cut keeps everything but the sound: cover (the same bytes at the same address),
every tag, the format, one file per track, and the list has the new length (IMP-83).
Usage: python backend/tests/edit_rebuild_check.py   (project venv, ffmpeg; starts its own server)"""
import base64
import io
import os
import random
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time

import httpx
from mutagen import File
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FORMATS = {"mp3": ["-c:a", "libmp3lame", "-b:a", "192k"], "flac": ["-c:a", "flac"], "wav": [], "m4a": ["-c:a", "aac"],
           "opus": ["-c:a", "libopus"]}
CASES = ("effects", "title and effects", "title written during the rebuild", "saved as the page does, the year untouched")
FAILED = []


def check(ok: bool, what: str) -> None:
    print("ok  " if ok else "FAIL", what)
    if not ok:
        FAILED.append(what)


def picture(seed: int) -> str:
    r = random.Random(seed)
    img = Image.new("RGB", (400, 400))
    img.putdata([(r.randrange(256), x % 256, x // 400 % 256) for x in range(160000)])
    out = io.BytesIO()
    img.save(out, "JPEG", quality=95)
    return base64.b64encode(out.getvalue()).decode()


def tags(path: str) -> tuple:
    """(tags without the cover and title, length in seconds)."""
    f = File(path)
    skip = ("APIC", "covr", "metadata_block_picture", "TIT2", "title", "\xa9nam")
    return {str(k): str(getattr(v, "text", v)) for k, v in f.tags.items() if not str(k).startswith(skip)}, round(f.info.length)


def details_only(c: httpx.Client, lib: str) -> None:
    """An edit without effects, sent as the page sends it, reaches the file with its year and cover."""
    for x in [x for x in c.get("/library").json()["items"] if x["title"].startswith("case0")]:
        base = {k: x[k] for k in ("title", "artists", "albums", "genres", "year")}
        c.patch(f"/library/{x['id']}", json={**base, "year": str(x["year"]), "genres": ["Blues"], "base": base}).raise_for_status()
        c.post("/library/write-now")
        f = File(os.path.join(lib, c.get(f"/library/{x['id']}").json()["rel_path"]))
        text = " ".join(str(v)[:200] for v in f.tags.values()) if hasattr(f.tags, "values") else str(f.tags)
        what = f"{x['rel_path'].rsplit('.', 1)[-1]}, details only: "
        check("Blues" in text and "1999" in text, what + "the new genre and the year in the file")
        check(c.get(f"/library/{x['id']}/cover").status_code == 200, what + "its cover stays")


def main() -> None:
    tmp = tempfile.mkdtemp(prefix="ametone-rebuild-")
    lib = os.path.join(tmp, "lib")
    os.makedirs(lib)
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    env = {k: v for k, v in os.environ.items() if k not in ("SAVE_DIRECTORY", "REMOTE_URLS", "AMETONE_PLUGINS")}
    env.update(AMETONE_NO_PLUGIN_UPDATE="1", AMETONE_NO_DEFAULT_PLUGINS="1", AMETONE_AUTH="off")
    log = open(os.path.join(tmp, "log"), "w")
    srv = subprocess.Popen([sys.executable, os.path.join(ROOT, "backend/main.py"), "--save-dir", lib, "--cache-dir", os.path.join(tmp, "cache"),
                            "--host", "127.0.0.1", "--port", str(port)], env=env, stdout=log, stderr=subprocess.STDOUT)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=60)
    try:
        for _ in range(100):
            try:
                if c.get("/config").status_code == 200:
                    break
            except httpx.HTTPError:
                time.sleep(0.3)
        for n, case in enumerate(CASES):
            for ext, args in FORMATS.items():
                name = f"case{n}{ext}"
                src = os.path.join(tmp, f"{name}.{ext}")
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"aevalsrc=0.3*sin(2*PI*{300 + n * 40}*t):s=48000:d=40",
                                *args, src], check=True)
                with open(src, "rb") as fh:
                    c.post("/library/import", files={"files": (f"{name}.{ext}", fh)}).raise_for_status()
                i = next(x["id"] for x in c.get("/library").json()["items"] if name in (x.get("title") or x.get("filename") or ""))
                where = lambda: os.path.join(lib, c.get(f"/library/{i}").json()["rel_path"])  # noqa: B023,E731
                meta = {"title": name, "subtitle": "Sub", "artists": ["Anna", "Bob"], "albums": ["One", "Two"], "genres": ["Rock", "Jazz"],
                        "year": "1999", "custom_tags": [{"key": "Emotion", "value": "calm"}, {"key": "Track", "value": "3"}], "delimiter": ";"}
                c.patch(f"/library/{i}", json={**meta, "thumbnail_base64": picture(n * 10 + len(ext))}).raise_for_status()
                cover = c.get(f"/library/{i}/cover").content
                address = next(x for x in c.get("/library").json()["items"] if x["id"] == i).get("cover_hash")
                before, _ = tags(where())
                if n:
                    # The page sends the values the edit started from; what did not change comes from the index then.
                    base = {**meta, "year": 1999} if n == 3 else None
                    c.patch(f"/library/{i}", json={**meta, "title": name + " new", **({"base": base} if base else {})}).raise_for_status()
                writes = threading.Timer(0.12, lambda: httpx.post(f"http://127.0.0.1:{port}/library/write-now", timeout=60))
                if n == 2:
                    writes.start()
                r = c.post(f"/library/{i}/reprocess", json={"fx": {"reverb_mix": 0.4}, "start_time": 5, "end_time": 25})
                if n == 2:
                    writes.join()
                c.post("/library/write-now")
                what = f"{ext}, {case}: "
                check(r.status_code == 200, what + "rebuilt")
                after, length = tags(where())
                check(after == before, what + "every tag kept" + ("" if after == before else f" {set(before.items()) ^ set(after.items())}"))
                check(c.get(f"/library/{i}/cover").content == cover, what + "the same cover")
                check(bool(address) and c.get(f"/covers/{address}?s=96").status_code == 200, what + "the cover's address still answers")
                check(length == 20 == round(c.get(f"/library/{i}").json()["duration"]), what + "the new length, in the list too")
                check(len([f for f in os.listdir(lib) if name in f]) == 1, what + "one file")
        details_only(c, lib)
    finally:
        srv.terminate()
        srv.wait()
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"{len(FAILED)} failed" if FAILED else "all good")
    sys.exit(1 if FAILED else 0)


if __name__ == "__main__":
    main()
