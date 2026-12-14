"""
Music files moved, renamed, changed or deleted outside Ametone (spec LIB-59 to LIB-62), and the whole music folder away.

Starts its own server on a throwaway library; your library and server are not touched.
Usage: python backend/tests/outside_changes_check.py   (project venv, ffmpeg; about 2 min)
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time

import httpx
from mutagen.flac import FLAC
from mutagen.id3 import ID3, TALB, TIT2, TPE1, TXXX

from accounts_check import ROOT, free_port

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({str(detail)[:300]})"), flush=True)


def until(fn, s=15):
    end = time.time() + s
    while time.time() < end:
        try:
            if fn():
                return True
        except (httpx.HTTPError, KeyError, TypeError, IndexError, RuntimeError):
            pass
        time.sleep(0.3)
    return False


class Server:
    def __init__(self, lib, cache, **env):
        self.port = free_port()
        self.base = f"http://127.0.0.1:{self.port}"
        self.env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1",
                    "LIBRARY_WRITE_DELAY": "15", **env}
        self.log = open(cache + "-server.log", "a")

    def start(self, wait=True):
        self.p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(self.port), "--timeout-graceful-shutdown", "2"],
                                  env=self.env, stdout=self.log, stderr=self.log)
        for _ in range(60):
            try:
                r = httpx.get(self.base + "/config", timeout=2)
                time.sleep(1.5)  # its first look at the files
                return r
            except httpx.HTTPError:
                time.sleep(0.5)

    def stop(self):
        self.p.terminate()
        self.p.wait(20)


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-outside-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    os.makedirs(cache)
    srv = Server(lib, cache)
    c = httpx.Client(timeout=30)

    def tone(path, hz, seconds=4, **tags):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"sine=frequency={hz}:duration={seconds}",
                        *[x for k, v in tags.items() for x in ("-metadata", f"{k}={v}")], path], check=True)

    def api(method, path, body=None, ok=True):
        r = c.request(method, srv.base + path, json=body)
        if ok and r.status_code >= 400:
            raise RuntimeError(f"{method} {path}: {r.status_code} {r.text[:200]}")
        return r.json() if ok else r

    def rows():
        return {it["title"]: it for it in api("GET", "/library")["items"]}

    def save(vid, title, hz, ext="mp3"):
        f = os.path.join(tmp, f"{vid}.{ext}")
        tone(f, hz, title=title, artist="Tester", genre="Rock")
        with open(f, "rb") as fh:
            r = c.post(srv.base + "/library/upload", files={"audio": (f"{vid}.{ext}", fh)}, data={"meta": json.dumps({
                "video_id": vid, "filename_base": f"{title} - Tester", "meta": {"title": title, "artist": "Tester", "genre": "Rock"}})})
        r.raise_for_status()

    def sidecar(it):
        api("POST", "/library/write-now")
        with open(os.path.join(lib, ".ametone", "meta", it["track_id"] + ".json")) as fh:
            return json.load(fh)

    path = lambda it: os.path.join(lib, it["rel_path"])  # noqa: E731
    try:
        srv.start()
        for i, t in enumerate(("Move", "Rename", "Edit", "Both", "Gone", "Waiting", "Copy")):
            save(f"vid{i:08d}", t, 300 + 40 * i)
        save("flac0000001", "Lossless", 700, "flac")
        for i, t in enumerate(("Old One", "Old Two")):  # taken in as they are: no id in the file
            tone(os.path.join(lib, f"{t}.mp3"), 800 + 50 * i, 4 + i, title=t, artist="Tester")
        api("POST", "/library/discover?recursive=true")
        r = rows()
        check("ten tracks", len(r) == 10, list(r))
        pl = api("POST", "/playlists", {"name": "All"})
        for it in r.values():
            api("POST", f"/playlists/{pl['id']}/tracks", {"track_id": it["track_id"]})
        count = lambda: next(p["count"] for p in api("GET", "/playlists")["items"] if p["id"] == pl["id"])  # noqa: E731
        check("all of them in a playlist", count() == 10, count())
        api("PATCH", f"/library/{r['Gone']['id']}/favorite", {"favorite": True})
        tag = ID3(path(r["Move"])).getall("TXXX:AMETONE_ID")
        check("a saved file carries its track's id", tag and tag[0].text[0].endswith("/" + r["Move"]["track_id"]), tag)
        check("so does a FLAC", (FLAC(path(r["Lossless"])).get("AMETONE_ID") or [""])[0].endswith(r["Lossless"]["track_id"]))
        check("a file taken in as it is stays untouched", not ID3(path(r["Old One"])).getall("TXXX:AMETONE_ID"))

        # ---- pages hear of it
        news = []

        def listen():
            try:
                with httpx.stream("GET", srv.base + "/playback/events?device=t&name=t&kind=browser", timeout=None) as s:
                    kind = ""
                    for line in s.iter_lines():
                        if line.startswith("event: "):
                            kind = line[7:]
                        elif line.startswith("data: ") and kind == "library":
                            news.append(json.loads(line[6:]))
            except httpx.HTTPError:
                pass  # the server stopped
        threading.Thread(target=listen, daemon=True).start()
        time.sleep(0.5)

        # ---- moved, renamed, edited, both
        os.makedirs(os.path.join(lib, "Rock", "Deep"))
        os.rename(path(r["Move"]), os.path.join(lib, "Rock", "Deep", os.path.basename(path(r["Move"]))))
        os.rename(path(r["Rename"]), os.path.join(lib, "my own name.mp3"))
        f = ID3(path(r["Edit"]))
        f.setall("TALB", [TALB(encoding=3, text="From Outside")])
        f.save()
        f = ID3(path(r["Both"]))
        f.setall("TIT2", [TIT2(encoding=3, text="Both Changed")])
        f.save()
        os.rename(path(r["Both"]), os.path.join(lib, "Rock", "both.mp3"))
        os.rename(path(r["Old One"]), os.path.join(lib, "Rock", "old one, elsewhere.mp3"))
        check("a moved file is followed", until(lambda: rows()["Move"]["rel_path"] == "Rock/Deep/" + os.path.basename(path(r["Move"]))), rows().get("Move"))
        n = rows()
        check("a renamed one too", n["Rename"]["rel_path"] == "my own name.mp3" and n["Rename"]["id"] == r["Rename"]["id"], n["Rename"])
        check("a detail changed outside wins, the others stay", n["Edit"]["album"] == "From Outside" and n["Edit"]["artists"] == ["Tester"] and n["Edit"]["genres"] == ["Rock"], n["Edit"])
        check("changed and renamed at once", n.get("Both Changed", {}).get("rel_path") == "Rock/both.mp3" and n["Both Changed"]["id"] == r["Both"]["id"], list(n))
        check("one from before the id is known by its size and date", n["Old One"]["rel_path"] == "Rock/old one, elsewhere.mp3" and n["Old One"]["id"] == r["Old One"]["id"], n["Old One"])
        check("nothing is missing, nobody is told of a loss", not any(it.get("missing") for it in n.values()) and not any(x.get("lost") for x in news) and news, news)
        check("the playlist still has them all", count() == 10)
        check("the audio plays from the new place", c.get(f"{srv.base}/library/{n['Move']['id']}/audio").status_code == 200)

        # ---- deleted, and back
        keep = os.path.join(tmp, "kept.mp3")
        shutil.move(path(n["Gone"]), keep)
        os.remove(path(n["Old Two"]))
        check("a deleted file: its track stays, marked", until(lambda: rows()["Gone"].get("missing") and rows()["Old Two"].get("missing")), rows()["Gone"])
        check("one message for both", [x["lost"] for x in news if x.get("lost")] == [2], news)
        check("with its Favorite and its place in the playlist", rows()["Gone"]["favorite"] and count() == 10)
        check("playing it says so", c.get(f"{srv.base}/library/{n['Gone']['id']}/audio").json()["detail"] == "This track's file is not found.")
        share = api("POST", "/shares", {"kind": "playlist", "ref": pl["id"], "title": "All", "duration": "24h"})
        guest = [t["title"] for t in c.get(f"{srv.base}/share/{share['token']}/api/info", headers={"X-Ametone-Guest": "guestAAAA1"}).json()["items"]]
        check("guests do not see it", len(guest) == 8 and "Gone" not in guest, guest)
        tone(os.path.join(tmp, "new.mp3"), 1500, title="Newcomer")
        with open(os.path.join(tmp, "new.mp3"), "rb") as fh:
            done = c.post(srv.base + "/library/import", files={"files": (os.path.basename(path(n["Gone"])), fh)}).json()
        check("another file of its name does not take its place", done["imported"] and until(lambda: "Newcomer" in rows()) and rows()["Gone"].get("missing"), done)
        api("PATCH", f"/library/{n['Gone']['id']}", {"year": "1999"})
        shutil.move(keep, os.path.join(lib, "Rock", "back again.mp3"))
        check("back under another name: found", until(lambda: not rows()["Gone"].get("missing")) and rows()["Gone"]["rel_path"] == "Rock/back again.mp3", rows()["Gone"])
        api("POST", "/library/write-now")
        g = rows()["Gone"]
        check("an edit made meanwhile reaches it, in its folder", g["rel_path"].startswith("Rock/") and str(ID3(path(g)).get("TDRC")) == "1999", g["rel_path"])

        # ---- an edit of our own that still waits
        w = rows()["Waiting"]
        api("PATCH", f"/library/{w['id']}", {"title": "Waiting Mine", "artists": ["Tester"]})
        f = ID3(path(w))
        f.setall("TALB", [TALB(encoding=3, text="Theirs")])
        f.save()
        check("a waiting edit is not undone by the older file", until(lambda: (rows().get("Waiting Mine") or {}).get("album") == "Theirs"), [(k, v["album"]) for k, v in rows().items()])
        time.sleep(1)
        api("POST", "/library/write-now")
        w = rows()["Waiting Mine"]
        f = ID3(path(w))
        check("then both are in the file", str(f["TIT2"]) == "Waiting Mine" and str(f["TALB"]) == "Theirs", f.pprint()[:300])
        stamp = w["updated_at"]
        time.sleep(4)
        check("our own write is no outside change", rows()["Waiting Mine"]["updated_at"] == stamp)

        # ---- a copy, another program's own tags, a FLAC
        shutil.copy(path(rows()["Copy"]), os.path.join(lib, "copy of it.mp3"))
        f = ID3(os.path.join(lib, "copy of it.mp3"))
        f.setall("TIT2", [TIT2(encoding=3, text="The Copy")])
        f.add(TXXX(encoding=3, desc="MusicBrainz Track Id", text="x"))
        f.save()
        time.sleep(3.5)
        check("a copy does not touch its track", rows()["Copy"]["rel_path"] == r["Copy"]["rel_path"] and "The Copy" not in rows())
        api("POST", "/library/discover?recursive=true")
        check("Look for New Files takes it as a new track", rows()["The Copy"]["track_id"] != r["Copy"]["track_id"], list(rows()))
        api("PATCH", f"/library/{r['Lossless']['id']}", {"album": "Edited Here"})
        api("POST", "/library/write-now")
        x = rows()["Lossless"]
        check("an edit reaches a FLAC file", FLAC(path(x)).get("ALBUM") == ["Edited Here"], dict(FLAC(path(x)).tags))
        f = FLAC(path(x))
        f["ARTIST"] = ["Tester", "Second"]
        f.save()
        check("and back from it", until(lambda: rows()["Lossless"]["artists"] == ["Second", "Tester"]), rows()["Lossless"]["artists"])
        f = ID3(path(rows()["Edit"]))
        f.setall("TPE1", [TPE1(encoding=3, text="")])
        f.delall("TPE1")
        f.save()
        check("a detail removed outside is removed", until(lambda: rows()["Edit"]["artists"] == []), rows()["Edit"])

        # ---- a file moves and another one takes its place at once
        was = rows()["Edit"]
        os.rename(path(was), os.path.join(lib, "Rock", "edit moved.mp3"))
        tone(path(was), 1700, 9, title="Usurper")
        check("another file in a moved one's place is not it", until(lambda: rows()["Edit"]["rel_path"] == "Rock/edit moved.mp3") and rows()["Edit"]["id"] == was["id"], rows()["Edit"])
        away = os.path.join(tmp, "x.mp3")
        os.rename(os.path.join(lib, "Rock", "old one, elsewhere.mp3"), away)
        tone(os.path.join(lib, "Rock", "old one, elsewhere.mp3"), 1900, 8, title="Second Usurper")
        check("nor in a lost one's", until(lambda: rows()["Old One"].get("missing")), rows()["Old One"])
        api("POST", "/library/discover?recursive=true")
        check("both are tracks of their own when looked for", {"Usurper", "Second Usurper"} <= set(rows()) and rows()["Old One"].get("missing"), list(rows()))
        os.rename(away, os.path.join(lib, "Rock", "old one, again.mp3"))
        check("and the lost one comes back under its own name", until(lambda: rows()["Old One"]["rel_path"] == "Rock/old one, again.mp3"), rows()["Old One"])

        # ---- while the server is off
        srv.stop()
        os.rename(path(sidecar_rel(lib, "Copy")), os.path.join(lib, "Rock", "moved while off.mp3"))
        os.rename(os.path.join(lib, "my own name.mp3"), os.path.join(tmp, "away.mp3"))
        srv.start()
        check("moved while the server was off", until(lambda: rows()["Copy"]["rel_path"] == "Rock/moved while off.mp3"), rows()["Copy"])
        check("deleted while it was off: kept, also after another start", rows()["Rename"].get("missing") and count() == 10, rows()["Rename"])
        srv.stop()
        srv.start()
        check("and after the next one", rows()["Rename"].get("missing") and count() == 10)

        # ---- Look Again, Remove
        with open(os.path.join(tmp, "away.mp3"), "rb") as fh:
            done = c.post(srv.base + "/library/import", files={"files": ("away.mp3", fh)}).json()
        check("importing the lost file gives it back to its track", done["imported"] and done["imported"][0]["track_id"] == r["Rename"]["track_id"] and not rows()["Rename"].get("missing"), done)
        check("Look Again", api("POST", "/library/look") == {"away": False, "found": 0, "missing": 1}, api("POST", "/library/look"))
        gone = api("DELETE", f"/library/{rows()['Old Two']['id']}")
        check("Remove: the track goes for good, not into the Trash", gone["trashed"].get("gone") and "Old Two" not in rows() and not api("GET", "/library/trash")["items"] and count() == 9, gone)

        # ---- the whole folder away
        side = os.path.join(tmp, "unplugged")
        before = rows()
        os.rename(lib, side)
        os.makedirs(lib)
        check("the folder away: said once asked", until(lambda: api("GET", "/config")["library"].get("away")), api("GET", "/config"))
        now = rows()
        check("nothing is marked missing", len(now) == len(before) and not any(it.get("missing") for it in now.values()))
        one = now["Edit"]
        no = api("PATCH", f"/library/{one['id']}/favorite", {"favorite": True}, ok=False)
        check("no change is taken", no.status_code == 503 and no.json()["detail"] == "The music folder can't be reached.", no.text)
        check("Look Again says so", api("POST", "/library/look")["away"])
        check("nothing was made in its place", os.listdir(lib) == [], os.listdir(lib))
        os.rmdir(lib)
        os.rename(side, lib)
        check("back by itself", until(lambda: not api("GET", "/config")["library"].get("away")) and api("PATCH", f"/library/{one['id']}/favorite", {"favorite": True})["favorite"])
        os.rename(os.path.join(lib, "Rock", "moved while off.mp3"), os.path.join(lib, "after.mp3"))
        check("and changes are noticed again", until(lambda: rows()["Copy"]["rel_path"] == "after.mp3"), rows()["Copy"])

        # ---- away at the start
        srv.stop()
        os.rename(lib, side)
        os.makedirs(lib)
        first = srv.start()
        check("started without the folder: 504, as a server that is not there", first.status_code == 504 and first.json().get("away"), first.text[:200])
        check("and nothing is made in its place", os.listdir(lib) == [], os.listdir(lib))
        os.rmdir(lib)
        os.rename(side, lib)
        check("it starts over when the folder is there", until(lambda: len(rows()) == len(before), 40))
        check("with everything it had", count() == 9 and rows()["Gone"]["favorite"] and api("GET", "/shares")["shares"])
    finally:
        if srv.p.poll() is None:
            srv.stop()
        shutil.rmtree(tmp, ignore_errors=True)
    quiet()
    print("\nALL PASSED" if all(results) else f"\n{results.count(False)} FAILED", f"({len(results)})")
    return 0 if all(results) else 1


def sidecar_rel(lib, title):
    """A track's row as `path` wants it, read from the records (the server is off)."""
    meta = os.path.join(lib, ".ametone", "meta")
    for f in os.listdir(meta):
        with open(os.path.join(meta, f)) as fh:
            d = json.load(fh)
        if d["metadata"]["title"] == title:
            return d
    raise KeyError(title)


def quiet():
    """Nothing is opened when nothing changed, and only the changed file when one did."""
    tmp = tempfile.mkdtemp(prefix="ametone-outside-")
    lib = os.path.join(tmp, "music")
    os.makedirs(lib)
    for i in range(5):
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"sine=frequency={300 + 50 * i}:duration=2", "-metadata", f"title=T{i}", os.path.join(lib, f"{i}.mp3")], check=True)
    code = """
import os, sys
from ametone import file_tags, library_files, store
store.discover_unindexed()
seen = []
real = file_tags.details
file_tags.details = lambda p: (seen.append(os.path.basename(p)), real(p))[1]
library_files.look(); a = len(seen)
os.utime(os.path.join(sys.argv[1], '1.mp3')); library_files.look(); b = list(seen)
os.remove(os.path.join(sys.argv[1], '2.mp3')); os.rename(os.path.join(sys.argv[1], '3.mp3'), os.path.join(sys.argv[1], 'x.mp3')); seen.clear()
library_files.look(); d = list(seen); seen.clear()
library_files.look(); library_files.look()
print('RESULT', a, b, sorted(set(d)), seen)
"""
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": os.path.join(tmp, "cache"), "PYTHONPATH": ROOT}
    out = subprocess.run([sys.executable, "-c", code, lib], env=env, capture_output=True, text=True)
    line = next((x for x in out.stdout.splitlines() if x.startswith("RESULT")), out.stderr[-600:])
    check("nothing is opened when nothing changed, else only that file", line == "RESULT 0 ['1.mp3'] ['x.mp3'] []", line)
    shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
