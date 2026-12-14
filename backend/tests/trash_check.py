"""
Trash (docs/plan.md 24): a deleted track waits 30 days, hidden everywhere, and Restore puts it back where it was.

Starts its own server on a throwaway folder (needs ffmpeg); your library and server are not touched.
Usage: python backend/tests/trash_check.py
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


class Server:
    def __init__(self, lib, cache):
        s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
        env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1", "LIBRARY_WRITE_DELAY": "0"}
        self.p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                                  env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
        for _ in range(60):
            try:
                self.c.get("/config", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.5)

    def stop(self):
        self.c.post("/library/write-now")
        self.p.terminate(); self.p.wait(10)


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-trash-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    mp3 = os.path.join(tmp, "a.mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=f=440:d=2", mp3], check=True)
    sv = Server(lib, cache); c = sv.c
    try:
        for i, name in enumerate(("One", "Two", "Three")):
            meta = {"video_id": f"vid{i}", "filename_base": f"{name} - Tester", "meta": {"title": name, "artist": "Tester"}}
            c.post("/library/upload", data={"meta": json.dumps(meta)}, files={"audio": ("a.mp3", open(mp3, "rb"))}).raise_for_status()
        items = {it["title"]: it for it in c.get("/library").json()["items"]}
        one, two = items["One"], items["Two"]
        pl = c.post("/playlists", json={"name": "Mix"}).json()["id"]
        for t in ("Three", "Two", "One"):
            c.post(f"/playlists/{pl}/tracks", json={"track_id": items[t]["track_id"]})
        before = c.get(f"/playlists/{pl}").json()["track_ids"]
        sh = c.post("/shares", json={"kind": "playlist", "ref": pl, "duration": "7d"}).json()["token"]
        c.patch(f"/library/{two['id']}/favorite", json={"favorite": True})
        r = c.delete(f"/library/{two['id']}")
        check("delete answers", r.status_code == 200, r.text)
        titles = [it["title"] for it in c.get("/library").json()["items"]]
        check("gone from the library", "Two" not in titles, titles)
        check("gone from the playlist", two["track_id"] not in c.get(f"/playlists/{pl}").json()["track_ids"])
        check("gone from the share link", all(it["title"] != "Two" for it in c.get(f"/share/{sh}/api/info").json().get("items", [])))
        check("its file moved out of the music folder", not os.path.exists(os.path.join(lib, two["rel_path"])))
        check("into .ametone/trash", any(f.startswith(two["track_id"]) for f in os.listdir(os.path.join(lib, ".ametone", "trash"))))
        tr = c.get("/library/trash").json()
        check("the Trash lists it with 30 days left", [x["title"] for x in tr["items"]] == ["Two"] and tr["items"][0]["days_left"] == 30, tr)
        sv.stop(); sv = Server(lib, cache); c = sv.c
        check("still in the Trash after a restart", "Two" not in [it["title"] for it in c.get("/library").json()["items"]])
        r = c.post(f"/library/trash/{two['track_id']}/restore")
        check("restore answers", r.status_code == 200, r.text)
        back = {it["title"]: it for it in c.get("/library").json()["items"]}
        check("back in the library", "Two" in back)
        check("its file back where it was", os.path.exists(os.path.join(lib, two["rel_path"])))
        check("back in the playlist at the same place", c.get(f"/playlists/{pl}").json()["track_ids"] == before, c.get(f"/playlists/{pl}").json()["track_ids"])
        check("back in the share link", any(it["title"] == "Two" for it in c.get(f"/share/{sh}/api/info").json().get("items", [])))
        check("its Favorite kept", bool(back["Two"].get("favorite")), back["Two"].get("favorite"))
        check("the Trash is empty", c.get("/library/trash").json()["items"] == [])
        c.delete(f"/library/{back['One']['id']}")
        r = c.post("/library/trash/empty")
        check("Empty Trash deletes it for good", r.json().get("deleted") == 1 and not os.path.exists(os.path.join(lib, ".ametone", "meta", one["track_id"] + ".json")), r.text)
        check("and its file", not any(f.startswith(one["track_id"]) for f in os.listdir(os.path.join(lib, ".ametone", "trash"))))
        three = back["Three"]
        c.delete(f"/library/{three['id']}")
        sv.stop()
        idx_path = os.path.join(lib, ".ametone", "trash", "index.json")
        idx = json.load(open(idx_path))
        idx[three["track_id"]]["at"] -= 31 * 86400
        json.dump(idx, open(idx_path, "w"))
        sv = Server(lib, cache); c = sv.c
        time.sleep(1)
        check("after 30 days it goes by itself", c.get("/library/trash").json()["items"] == [], c.get("/library/trash").json())
    finally:
        sv.stop()
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
