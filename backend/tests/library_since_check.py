"""
The library list fetched as changes (docs/plan.md 36): `GET /library?since=<rev>` answers only the rows that changed
and the ids that went. Every kind of change must show: an edit, a Favorite, a play, a delete, a restore, a new track;
an unknown or old rev gets the whole list. A new route that changes tracks is covered without counting anything,
because the server compares each row with what it sent before (changes.py); this check keeps it that way.

Starts its own server on a throwaway folder (needs ffmpeg); your library and server are not touched.
Usage: python backend/tests/library_since_check.py
"""
import json
import os
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from trash_check import Server, check, results  # noqa: E402


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-since-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    mp3 = os.path.join(tmp, "a.mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=f=440:d=2", mp3], check=True)
    sv = Server(lib, cache); c = sv.c

    def upload(i, name):
        meta = {"video_id": f"vid{i}", "filename_base": f"{name} - Tester", "meta": {"title": name, "artist": "Tester"}}
        c.post("/library/upload", data={"meta": json.dumps(meta)}, files={"audio": ("a.mp3", open(mp3, "rb"))}).raise_for_status()

    def since(rev):
        return c.get("/library", params={"since": rev}).json()

    try:
        for i, name in enumerate(("One", "Two", "Three")):
            upload(i, name)
        full = c.get("/library").json()
        check("the whole list has a rev", bool(full.get("rev")) and "removed" not in full, list(full))
        rows = {it["title"]: it for it in full["items"]}
        rev = full["rev"]

        a = since(rev)
        check("nothing changed: no rows, nothing removed", a.get("items") == [] and a.get("removed") == [], a)
        check("the rev stays when nothing changed", a.get("rev") == rev, (a.get("rev"), rev))

        def step(name, do, want_ids=(), want_removed=()):
            nonlocal rev
            do()
            r = since(rev)
            if callable(want_ids):
                want_ids = want_ids()  # rows that exist only after the step (a restore, a new track)
            got = sorted(it["id"] for it in r.get("items", []))
            check(f"{name}: only the changed rows", got == sorted(want_ids), (got, sorted(want_ids)))
            check(f"{name}: removed ids", sorted(r.get("removed", [])) == sorted(want_removed), r.get("removed"))
            check(f"{name}: a new rev", r.get("rev") != rev, r.get("rev"))
            rev = r["rev"]
            return r

        one, two, three = rows["One"], rows["Two"], rows["Three"]
        r = step("edit", lambda: c.patch(f"/library/{one['id']}", json={"title": "One Edited"}).raise_for_status(), [one["id"]])
        check("edit: the row carries the new title", r["items"][0]["title"] == "One Edited", r["items"][0]["title"])
        step("favorite", lambda: c.patch(f"/library/{two['id']}/favorite", json={"favorite": True}).raise_for_status(), [two["id"]])
        step("play", lambda: c.post(f"/library/{three['id']}/played").raise_for_status(), [three["id"]])
        step("delete", lambda: c.delete(f"/library/{two['id']}").raise_for_status(), [], [two["id"]])
        r = step("restore", lambda: c.post(f"/library/trash/{two['track_id']}/restore").raise_for_status(),
                 lambda: [it["id"] for it in c.get("/library").json()["items"] if it["title"] == "Two"])
        r = step("new track", lambda: upload(9, "Four"), lambda: [it["id"] for it in c.get("/library").json()["items"] if it["title"] == "Four"])

        whole = c.get("/library").json()
        for bad in ("nonsense", "0000.1", rev.split(".")[0] + ".99999"):
            b = since(bad)
            check(f"unknown rev {bad!r}: the whole list", "removed" not in b and len(b["items"]) == len(whole["items"]), list(b))
        st = c.get("/stats", params={"range": "month"})
        tag = st.headers.get("etag")
        check("stats carry an ETag", st.status_code == 200 and bool(tag), dict(st.headers))
        same = c.get("/stats", params={"range": "month"}, headers={"If-None-Match": tag})
        check("unchanged stats: 304 without a body", same.status_code == 304 and not same.content, same.status_code)
        c.post(f"/library/{one['id']}/played").raise_for_status()
        c.post("/stats/listen", json={"track_id": one["track_id"], "seconds": 30, "source": "device"})
        moved = c.get("/stats", params={"range": "month"}, headers={"If-None-Match": tag})
        check("changed stats: the new report", moved.status_code == 200 and moved.headers.get("etag") != tag, moved.status_code)
        old = since(full["rev"])
        check("an older rev gets every change since", {it["title"] for it in old["items"]} >= {"One Edited", "Two", "Three", "Four"}, [it["title"] for it in old["items"]])
    finally:
        sv.stop()
    print(f"{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
