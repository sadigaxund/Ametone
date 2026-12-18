"""The import queue: links sent once are imported on the server, one at a time, also after a restart; a failure is
tried again, a song no source has is not; an item waiting or in the library is not taken twice. A stand-in plugin.

Usage (own throwaway servers): python backend/tests/import_queue_check.py   (ffmpeg)"""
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
PLUGIN = '''
import math, os, struct, time, wave
class NoMatch(RuntimeError):
    not_found = True
class Source:
    api, id, name, hint = 1, "guard", "Guard", "Paste a link"
    def item_id(self, url):
        return "g-" + url.split("/track/")[1] if "guard.test/track/" in url else None
    def info(self, url):
        n = url.split("/track/")[1]
        return {"title": "Song " + n, "author": "A, B", "artists": ["A, B", "C"], "album": "Al", "track": 3, "duration": 2,
                "upload_date": "19990101"}
    def fetch(self, url, dest_dir, item_id, progress):
        n = url.split("/track/")[1]
        if n == "missing":
            raise NoMatch("not anywhere")
        if n == "bad":
            raise RuntimeError("broken")
        progress(50.0)
        time.sleep(0.8)
        out = os.path.join(dest_dir, item_id + ".wav")
        with wave.open(out, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050)
            w.writeframes(b"".join(struct.pack("<h", int(8000 * math.sin(i / 10))) for i in range(22050 * 2)))
        return out
'''


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


class Server:
    def __init__(self, lib, cache, site):
        s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
        env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1",
               "LIBRARY_WRITE_DELAY": "0", "AMETONE_NO_PLUGIN_UPDATE": "1", "PYTHONPATH": site}
        env.pop("AMETONE_PLUGINS", None)
        self.p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                                  env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
        for _ in range(60):
            try:
                self.c.get("/config", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.5)

    def stop(self, hard=False):
        (self.p.kill if hard else self.p.terminate)()
        self.p.wait(10)


def wait(c, until, secs=40):
    for _ in range(secs * 4):
        st = c.get("/import-queue").json()
        if until(st):
            return st
        time.sleep(0.25)
    return st


def by_title(st):
    return {it["title"]: it for it in st["items"]}


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-queue-")
    lib, cache, site = (os.path.join(tmp, x) for x in ("music", "cache", "site"))
    for d in (lib, site, os.path.join(site, "ametone_guard-1.0.dist-info")):
        os.makedirs(d)
    open(os.path.join(site, "ametone_guard-1.0.dist-info", "METADATA"), "w").write("Metadata-Version: 2.1\nName: ametone-guard\nVersion: 1.0\n")
    open(os.path.join(site, "ametone_guard-1.0.dist-info", "entry_points.txt"), "w").write("[ametone.sources]\nguard = ametone_guard:Source\n")
    open(os.path.join(site, "ametone_guard.py"), "w").write(PLUGIN)
    link = lambda n: {"url": f"https://guard.test/track/{n}", "title": f"Song {n}", "author": "A", "duration": 2, "thumbnail": "https://guard.test/c.jpg"}
    sv = Server(lib, cache, site)
    try:
        c = sv.c
        check("the server offers the queue", "import-queue" in c.get("/config").json().get("features", []))
        r = c.post("/import-queue", json={"items": [link(1), link(2), link(3), link("missing"), link("bad")], "later": False}).json()
        check("five links are queued", r["added"] == 5, r)
        again = c.post("/import-queue", json={"items": [link(1)], "later": False}).json()
        check("one already waiting is not taken twice", again["added"] == 0, again)
        st = wait(c, lambda s: by_title(s).get("Song 1", {}).get("progress"))
        check("the one worked on says how far it is", by_title(st)["Song 1"].get("progress") == 45, st["items"][0])
        check("each has its picture", by_title(st)["Song 2"].get("thumbnail") == "https://guard.test/c.jpg")
        st = wait(c, lambda s: by_title(s).get("Song 1", {}).get("state") == "done")
        check("the first is imported while the others wait", by_title(st)["Song 1"]["state"] == "done"
              and any(it["state"] in ("waiting", "working") for it in st["items"]), st)
        lib_items = c.get("/library").json()["items"]
        check("it is in the library at once", any(t["title"] == "Song 1" for t in lib_items))
        song = next(t for t in lib_items if t["title"] == "Song 1")
        check("with each artist, the album and the year", song["artists"] == ["A, B", "C"] and song["album"] == "Al" and song["year"] == 1999, song)
        check("and the track number", c.get(f"/library/{song['id']}").json().get("custom_fields", {}).get("Track") == "3")
        # Stopped hard while items wait: they go on after the start.
        sv.stop(hard=True)
        sv = Server(lib, cache, site); c = sv.c
        st = wait(c, lambda s: all(it["state"] not in ("waiting", "working") for it in s["items"]))
        t = by_title(st)
        check("after a restart the rest are imported", t["Song 2"]["state"] == "done" and t["Song 3"]["state"] == "done", st)
        check("a song no source has is told apart and not tried again", t["Song missing"]["state"] == "notfound"
              and "None of your sources" in t["Song missing"]["reason"], t["Song missing"])
        check("a failed one waits to be tried again", t["Song bad"]["state"] == "retrying" and t["Song bad"]["reason"], t["Song bad"])
        check("all three are in the library", sum(x["title"].startswith("Song ") for x in c.get("/library").json()["items"]) == 3)
        r = c.post("/import-queue", json={"items": [link(1), link(4)], "later": True}).json()
        t = by_title(r)
        check("one the library has whole is not imported again", t["Song 1"]["state"] == "already" and r["added"] == 1, r)
        st = wait(c, lambda s: by_title(s)["Song 4"]["state"] == "done")
        four = next((x for x in c.get("/library").json()["items"] if x["title"] == "Song 4"), None)
        check("Review Later puts it in Unresolved", bool(four and four.get("unresolved")), four)
        c.post("/import-queue/retry", json={"ids": []})
        check("Try Again sends a failed one back", by_title(c.get("/import-queue").json())["Song missing"]["state"] in ("waiting", "working", "notfound"))
        st = c.post("/import-queue", json={"items": [link("missing")], "later": False}).json()
        check("a failed one sent again is listed once", sum(it["title"] == "Song missing" for it in st["items"]) == 1, st)
        c.post("/import-queue/stop")
        wait(c, lambda s: not s["active"])
        c.post("/import-queue", json={"items": [link("missing")], "later": False})
        wait(c, lambda s: not s["active"])
        st = c.post("/import-queue", json={"items": [link(5), link(6), link(7)], "later": False}).json()
        check("one that failed in an earlier run is marked as such", by_title(st)["Song missing"].get("old") is True
              and not by_title(st)["Song 5"].get("old"), st)
        c.post("/import-queue/stop")
        st = c.get("/import-queue").json()
        check("Stop drops what waits", not any(it["state"] == "waiting" for it in st["items"]), st)
    finally:
        sv.stop()
    print(f"{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
