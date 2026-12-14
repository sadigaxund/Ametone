"""A tagged folder tree is read fully, a folder import keeps its folders, and written tags carry what Jellyfin reads.

Usage (own throwaway server): python backend/tests/library_files_check.py   (ffmpeg; about 10 s)"""
import io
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


def tone(path, f=440):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", f"sine=frequency={f}:duration=2", path], check=True)


def jpeg() -> bytes:
    from PIL import Image
    b = io.BytesIO()
    Image.new("RGB", (64, 64), (200, 30, 90)).save(b, "JPEG")
    return b.getvalue()


def main() -> int:
    from mutagen.flac import FLAC
    from mutagen.id3 import ID3, TIT2, TPE1, TPE2, TALB, TRCK, TXXX
    tmp = tempfile.mkdtemp(prefix="ametone-files-")
    lib, cache, src = (os.path.join(tmp, d) for d in ("music", "cache", "src"))
    album = os.path.join(lib, "Echo Valley", "Night Lines")
    os.makedirs(album)
    # A Picard-style MP3: display artist, ARTISTS as separate values, album artist, track number; art in cover.jpg.
    mp3 = os.path.join(album, "01 Lanterns.mp3")
    tone(mp3)
    t = ID3()
    t.add(TIT2(encoding=3, text="Lanterns"))
    t.add(TPE1(encoding=3, text="Mara Velde feat. Cove"))
    t.add(TXXX(encoding=3, desc="ARTISTS", text=["Mara Velde", "Cove"]))
    t.add(TPE2(encoding=3, text="Echo Valley"))
    t.add(TALB(encoding=3, text="Night Lines"))
    t.add(TRCK(encoding=3, text="1/9"))
    t.save(mp3)
    with open(os.path.join(album, "cover.jpg"), "wb") as fh:
        fh.write(jpeg())
    flac = os.path.join(album, "02 Tidal.flac")
    tone(flac, 550)
    f = FLAC(flac)
    f["TITLE"], f["ARTIST"], f["ALBUM"], f["TRACKNUMBER"] = "Tidal", ["Mara Velde", "Dune"], "Night Lines", "2"
    f.save()
    tone(os.path.join(lib, "untagged.mp3"), 660)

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
        n = c.post("/library/discover", params={"recursive": True}).json()["discovered"]
        check("discovery finds files in subfolders", n == 3, n)
        items = {it["title"]: it for it in c.get("/library").json()["items"]}
        lan, tid = items.get("Lanterns"), items.get("Tidal")
        check("tagged files are ready (not Unresolved)", lan and tid and not lan.get("unresolved") and not tid.get("unresolved"), items.keys())
        bare = [it for it in c.get("/library").json()["items"] if it["title"] == "untagged"]
        check("an untagged file goes in with its name as the title (not Unresolved)", len(bare) == 1 and not bare[0].get("unresolved") and not bare[0]["artists"], bare)
        check("looking at the files again keeps it", c.post("/library/look").status_code == 200 and c.get(f"/library/{bare[0]['id']}").json()["title"] == "untagged")
        # Review Later puts a file in Unresolved; Resolve (POST /library/resolve) takes it out as it is.
        with open(os.path.join(lib, "untagged.mp3"), "rb") as fh:
            raw = fh.read()
        later = c.post("/library/import", data={"later": "true"}, files={"files": ("Some Band - later (Live).mp3", raw + b"\0" * 64)}).json()
        check("Review Later: the import is in Unresolved", later["imported"] and later["imported"][0]["unresolved"], later)
        k = c.post("/library/resolve", json={"ids": [later["imported"][0]["id"]]}).json()
        again = [it for it in c.get("/library").json()["items"] if it["id"] == later["imported"][0]["id"]]
        check("Resolve takes it out as it is, the whole file name as its title", k["resolved"] == 1 and again and not again[0]["unresolved"]
              and again[0]["title"] == "Some Band - later (Live)" and not again[0]["artists"], (k, again))
        # Move to Unresolved, and an edit that changes nothing takes it out again, also one with `base` (the apps).
        aside = again[0]["id"]
        row = lambda: next(it for it in c.get("/library").json()["items"] if it["id"] == aside)  # noqa: E731
        k = c.post("/library/set-aside", json={"ids": [aside, 999999]}).json()
        check("Move to Unresolved", k["ids"] == [aside] and row()["unresolved"], k)
        same = {"title": again[0]["title"], "artists": [], "genres": [], "albums": [], "custom_tags": []}
        r = c.patch(f"/library/{aside}", json={**same, "base": same}).json()
        check("an edit that changes nothing resolves it", not r["unresolved"] and not row()["unresolved"], r)
        c.post("/library/set-aside", json={"ids": [aside]})
        c.post("/library/rebuild")
        check("it stays in Unresolved through a rebuild of the index", next(it for it in c.get("/library").json()["items"] if it["title"] == again[0]["title"])["unresolved"])
        check("ARTISTS values become separate artists", sorted(lan["artists"]) == ["Cove", "Mara Velde"], lan["artists"])
        check("FLAC multi-value ARTIST becomes separate artists", sorted(tid["artists"]) == ["Dune", "Mara Velde"], tid["artists"])
        check("album artist and track number are kept", lan.get("custom_fields", {}).get("Album Artist") == "Echo Valley" and lan["custom_fields"].get("Track") == "1",
              lan.get("custom_fields"))
        r = c.get(f"/library/{lan['id']}/cover")
        check("the folder's cover.jpg is the track's cover", r.status_code == 200 and r.content[:2] == b"\xff\xd8", r.status_code)

        # A folder import keeps its folders and brings its cover along.
        os.makedirs(os.path.join(src, "Disc"))
        tone(os.path.join(src, "Disc", "a.mp3"), 300)
        files = [("files", ("Imported Album/Disc/a.mp3", open(os.path.join(src, "Disc", "a.mp3"), "rb"), "audio/mpeg")),
                 ("files", ("Imported Album/cover.jpg", jpeg(), "image/jpeg"))]
        r = c.post("/library/import", files=files).json()
        check("folder import keeps its subfolders", os.path.isfile(os.path.join(lib, "Imported Album", "Disc", "a.mp3")), r)
        check("folder import brings the cover", os.path.isfile(os.path.join(lib, "Imported Album", "cover.jpg")))
        check("no errors for the cover", not r.get("errors"), r.get("errors"))

        # The same folder again, and the library's own folder chosen as a source: nothing is copied twice and no
        # nested folder appears.
        n_before = len(c.get("/library").json()["items"])
        again = [("files", ("Imported Album/Disc/a.mp3", open(os.path.join(src, "Disc", "a.mp3"), "rb"), "audio/mpeg")),
                 ("files", ("Imported Album/cover.jpg", jpeg(), "image/jpeg"))]
        r = c.post("/library/import", files=again).json()
        check("a file already in the library is not copied again", not r["imported"] and len(r.get("already", [])) == 1, r)
        own = [("files", (f"music/Echo Valley/Night Lines/{n}", open(os.path.join(album, n), "rb"), "audio/mpeg"))
               for n in ("01 Lanterns.mp3", "02 Tidal.flac")]
        r = c.post("/library/import", files=own).json()
        check("the library's own folder adds nothing", not r["imported"] and len(r.get("already", [])) == 2, r)
        check("and makes no folder", not os.path.exists(os.path.join(lib, "music")), os.listdir(lib))
        check("the library did not grow", len(c.get("/library").json()["items"]) == n_before)

        # Opening the same file in Import twice is the same source (so saving it again updates, never copies).
        ids = [c.post("/upload", files={"file": ("x.mp3", open(os.path.join(src, "Disc", "a.mp3"), "rb"), "audio/mpeg")}).json() for _ in range(2)]
        got = [i.get("id") or i.get("video_id") or i.get("source_id") for i in ids]
        check("the same file opened twice gets one id", got[0] and got[0] == got[1], got)
        # Look for New Files leaves exact copies of library tracks alone, and still adopts a new file.
        shutil.copy(os.path.join(album, "01 Lanterns.mp3"), os.path.join(lib, "Lanterns copy.mp3"))
        tone(os.path.join(lib, "Brand New.mp3"), 523)
        n0 = len(c.get("/library").json()["items"])
        r = c.post("/library/discover").json()
        names = [i.get("rel_path") or "" for i in c.get("/library").json()["items"]]
        check("discovery skips the copy", not any("Lanterns copy" in n for n in names), r)
        check("and adopts the new file", len(names) == n0 + 1 and any("Brand New" in n for n in names), (r, len(names), n0))
    finally:
        srv.terminate()
        srv.wait(10)

    # Written tags (the save path): separate artists, album artist, track number.
    sys.path.insert(0, ROOT)
    os.environ.update({"SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache})
    from ametone.render import embed_custom_metadata, embed_flac_metadata
    md = {"title": "Song", "artist": "Ann|Ben", "album": "Rec", "delimiter": "|",
          "custom_tags": [{"key": "Track", "value": "3"}]}
    out = os.path.join(src, "w.mp3")
    tone(out)
    embed_custom_metadata(out, "file:test", user_metadata=md)
    t = ID3(out)
    check("MP3: TPE1 holds each artist", [str(x) for x in t["TPE1"].text] == ["Ann", "Ben"], t["TPE1"].text)
    check("MP3: the typed form is kept", str(t["TXXX:DISPLAY ARTIST"].text[0]) == "Ann|Ben")
    check("MP3: ARTISTS as separate values", [str(x) for x in t["TXXX:ARTISTS"].text] == ["Ann", "Ben"])
    check("MP3: album artist and track", str(t["TPE2"].text[0]) == "Ann" and str(t["TRCK"].text[0]) == "3")
    check("MP3: Track is not a loose TXXX", "TXXX:Track" not in t)
    out = os.path.join(src, "w.flac")
    tone(out)
    embed_flac_metadata(out, "file:test", user_metadata=md)
    f = FLAC(out)
    check("FLAC: ARTISTS, ALBUMARTIST, TRACKNUMBER", f.get("ARTIST") == ["Ann", "Ben"] and f.get("ARTISTS") == ["Ann", "Ben"] and f.get("ALBUMARTIST") == ["Ann"] and f.get("TRACKNUMBER") == ["3"], dict(f))
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
