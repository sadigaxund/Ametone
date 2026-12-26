"""Edits reach M4A, Ogg Vorbis and Opus files in their own tags, cover and hidden id included, and changes made by another
program come back (LIB-61).

Usage (own throwaway server): python backend/tests/other_formats_check.py   (ffmpeg; about 30 s)"""
import base64
import io
import os
import shutil
import subprocess
import sys
import tempfile

import httpx
from mutagen import File
from PIL import Image

from outside_changes_check import Server, check, results, until  # noqa: E402

FORMATS = {"m4a": ["-c:a", "aac"], "ogg": ["-c:a", "libvorbis"], "opus": ["-c:a", "libopus"]}


def main() -> int:
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
    from ametone import file_tags
    tmp = tempfile.mkdtemp(prefix="ametone-formats-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    os.makedirs(cache)
    for i, (ext, codec) in enumerate(FORMATS.items()):
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"sine=frequency={400 + 100 * i}:duration=3",
                        *codec, "-metadata", f"title=Plain {ext}", "-metadata", "artist=Tester", os.path.join(lib, f"Plain {ext}.{ext}")], check=True)
    pic = io.BytesIO()
    Image.new("RGB", (64, 64), (200, 40, 40)).save(pic, "JPEG")
    srv = Server(lib, cache, LIBRARY_WRITE_DELAY="0")
    c = httpx.Client(timeout=30)
    try:
        srv.start()
        c.post(srv.base + "/library/discover?recursive=true").raise_for_status()
        rows = lambda: {it["title"]: it for it in c.get(srv.base + "/library").json()["items"]}  # noqa: E731
        check("three tracks found", len(rows()) == 3, list(rows()))
        for ext in FORMATS:
            it = rows()[f"Plain {ext}"]
            body = {"title": f"New {ext}", "subtitle": "Live", "artists": ["One", "Two"], "albums": ["First", "Second"], "genres": ["rock", "jazz"],
                    "year": "2001", "custom_tags": [{"key": "Mood", "value": "Calm"}, {"key": "Track", "value": "7"}],
                    "thumbnail_base64": base64.b64encode(pic.getvalue()).decode()}
            c.patch(f"{srv.base}/library/{it['id']}", json=body).raise_for_status()
            c.post(srv.base + "/library/write-now")
            it = rows()[f"New {ext}"]
            path = os.path.join(lib, it["rel_path"])
            d = file_tags.details(path)
            want = {"title": [f"New {ext}"], "subtitle": ["Live"], "artist": ["One", "Two"], "album": ["First"], "albums": ["First", "Second"],
                    "genre": ["Rock", "Jazz"], "year": ["2001"], "track": ["7"]}
            check(f"{ext}: the details are in the file", all(d.get(k) == v for k, v in want.items()), {k: d.get(k) for k in want})
            check(f"{ext}: the custom tag too", d["custom"].get("mood") == ["Calm"], d["custom"])
            check(f"{ext}: the new cover", bool(d["cover"]))
            check(f"{ext}: the track's id", d["id"].endswith("/" + it["track_id"]), d["id"])
            cover = d["cover"]
            r = c.get(f"{srv.base}/library/{it['id']}/cover")
            check(f"{ext}: the app shows the cover", r.status_code == 200 and r.content[:2] == b"\xff\xd8", r.status_code)
            c.patch(f"{srv.base}/library/{it['id']}", json={"year": "2002"}).raise_for_status()
            c.post(srv.base + "/library/write-now")
            it = rows()[f"New {ext}"]
            d = file_tags.details(os.path.join(lib, it["rel_path"]))
            check(f"{ext}: a later edit keeps the cover", d["cover"] == cover and d["year"] == ["2002"], (d["cover"], d["year"]))
            f = File(os.path.join(lib, it["rel_path"]))
            if ext == "m4a":
                f.tags["\xa9nam"] = [f"Outside {ext}"]
            else:
                f["title"] = [f"Outside {ext}"]
            f.save()
            c.post(srv.base + "/library/look")
            check(f"{ext}: a change made by another program comes back", until(lambda: f"Outside {ext}" in rows()), list(rows()))
        # WebM audio that a downloader named .mp3 (IMP-92): Import names it for what it is, its sound untouched.
        web = os.path.join(tmp, "Wrong Name.mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=900:duration=4", "-c:a", "libopus",
                        "-metadata", "title=Wrong Name", "-metadata", "artist=Tester", "-f", "webm", web], check=True)
        sound = lambda p: subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-map", "0:a:0", "-c", "copy", "-f", "md5", "-"], capture_output=True, text=True).stdout  # noqa: E731
        with open(web, "rb") as fh:
            got = c.post(srv.base + "/library/import", files={"files": ("Wrong Name.mp3", fh, "audio/mpeg")}).json()
        it = rows()["Wrong Name"]
        check("a wrongly named file comes in as what it is", it["rel_path"].endswith(".opus") and it["artists"] == ["Tester"], got)
        check("its sound is the same", sound(web) == sound(os.path.join(lib, it["rel_path"])) != "")
        c.patch(f"{srv.base}/library/{it['id']}", json={"thumbnail_base64": base64.b64encode(pic.getvalue()).decode()}).raise_for_status()
        c.post(srv.base + "/library/write-now")
        check("and takes a cover", c.get(f"{srv.base}/library/{it['id']}/cover").status_code == 200)
        # One already in the folder: made anew from itself it is a real MP3, and the file as it was stays the original.
        shutil.copyfile(web, os.path.join(lib, "Old Wrong.mp3"))
        c.post(srv.base + "/library/discover?recursive=true").raise_for_status()
        it = max(rows().values(), key=lambda t: t["id"])
        c.post(f"{srv.base}/library/{it['id']}/reprocess", json={"fx": {"original": True}}).raise_for_status()
        path = os.path.join(lib, it["rel_path"])
        with open(path, "rb") as fh:
            head = fh.read(3)
        c.patch(f"{srv.base}/library/{it['id']}", json={"thumbnail_base64": base64.b64encode(pic.getvalue()).decode()}).raise_for_status()
        c.post(srv.base + "/library/write-now")
        now = c.get(f"{srv.base}/library/{it['id']}").json()
        check("made anew it is an MP3 with a cover", head == b"ID3" and c.get(f"{srv.base}/library/{it['id']}/cover").status_code == 200, head)
        check("as long as before, its original kept", abs(now["duration"] - 4) < 0.2 and c.get(f"{srv.base}/library/originals/{now['youtube_id']}").json()["exists"], now["duration"])
    finally:
        srv.stop()
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"{'ALL PASSED' if all(results) else 'FAILED'} ({results.count(True)} of {len(results)})")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
