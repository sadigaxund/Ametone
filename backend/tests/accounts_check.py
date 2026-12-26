"""Accounts with their own data: two accounts, and every route tried against the other's data.

Usage (own throwaway server): python backend/tests/accounts_check.py   (ffmpeg; about 15 s)"""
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


def free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-accounts-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    for i, f in enumerate((440, 660)):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", f"sine=frequency={f}:duration=3",
                        os.path.join(lib, f"Tone {i}.mp3")], check=True)
    port = free_port()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_SETUP_CODE": "TEST2345", "LIBRARY_WRITE_DELAY": "0"}
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    try:
        for _ in range(60):
            try:
                httpx.get(base + "/config", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        a, b = httpx.Client(base_url=base, timeout=20), httpx.Client(base_url=base, timeout=20)
        # Before sign-in (run without accounts, chosen at the first start): the first person makes a playlist, hearts
        # a track, pins a group (all the first admin's).
        a.post("/auth/open", json={"code": "TEST2345"}).raise_for_status()
        a.post("/library/discover")
        items = a.get("/library").json()["items"]
        check("library has the two tones", len(items) == 2, len(items))
        t0, t1 = items[0], items[1]
        old_pl = a.post("/playlists", json={"name": "Before Accounts", "kind": "manual"}).json()["id"]
        a.patch(f"/library/{t0['id']}/favorite", json={"favorite": True})
        a.put("/pins", json={"items": [{"field": "album", "value": "Old Pin"}]})
        # Sign-in on: Ann is the first admin, Ben a member.
        a.post("/auth/setup", json={"name": "ann", "password": "password-ann", "code": "TEST-2345"}).raise_for_status()
        a.post("/auth/users", json={"name": "ben", "password": "password-ben", "role": "member"}).raise_for_status()
        b.post("/auth/login", json={"name": "ben", "password": "password-ben"}).raise_for_status()

        check("Ann keeps the data made before accounts", old_pl in [p["id"] for p in a.get("/playlists").json()["items"]])
        check("Ann keeps her Favorite", any(it["favorite"] for it in a.get("/library").json()["items"]))
        check("Ann keeps her pin", a.get("/pins").json()["items"] == [{"field": "album", "value": "Old Pin"}])

        check("Ben sees the shared music", len(b.get("/library").json()["items"]) == 2)
        check("Ben has no Favorites", not any(it["favorite"] for it in b.get("/library").json()["items"]))
        check("Ben sees none of Ann's playlists", b.get("/playlists").json()["items"] == [])
        check("Ben has no pins", b.get("/pins").json()["items"] == [])
        for method, path, body in (("GET", f"/playlists/{old_pl}", None), ("PATCH", f"/playlists/{old_pl}", {"name": "Mine"}),
                                   ("POST", f"/playlists/{old_pl}/tracks", {"track_id": t1["track_id"]}),
                                   ("DELETE", f"/playlists/{old_pl}", None)):
            r = b.request(method, path, json=body)
            check(f"Ben cannot {method} Ann's playlist", r.status_code == 404, r.status_code)
        check("Ann's playlist is still there", a.get(f"/playlists/{old_pl}").status_code == 200)

        # Ben's own data stays his.
        ben_pl = b.post("/playlists", json={"name": "Ben's", "kind": "manual"}).json()["id"]
        b.patch(f"/library/{t1['id']}/favorite", json={"favorite": True})
        b.post(f"/library/{t1['id']}/played")
        b.put("/pins", json={"items": [{"field": "artist", "value": "Ben Pin"}]})
        b.put("/fx-presets", json={"eq": [{"name": "Ben EQ", "bands": [1, 0, 0, 0, 0]}], "looks": [], "looks_order": [], "looks_hidden": []})
        b.post("/stats/listen", json={"track_id": t1["track_id"], "seconds": 120, "played": True, "finished": True, "skipped": False, "source": "server"})
        ann_lib = {it["id"]: it for it in a.get("/library").json()["items"]}
        ben_lib = {it["id"]: it for it in b.get("/library").json()["items"]}
        check("Ben's heart is his alone", ben_lib[t1["id"]]["favorite"] and not ann_lib[t1["id"]]["favorite"])
        check("Ann's heart is hers alone", ann_lib[t0["id"]]["favorite"] and not ben_lib[t0["id"]]["favorite"])
        check("Ben's play count is his", ben_lib[t1["id"]]["play_count"] == 1 and not ann_lib[t1["id"]].get("play_count"))
        check("Ann does not see Ben's playlist", ben_pl not in [p["id"] for p in a.get("/playlists").json()["items"]])
        check("Ann cannot open Ben's playlist", a.get(f"/playlists/{ben_pl}").status_code == 404)
        check("pins stay apart", a.get("/pins").json()["items"][0]["value"] == "Old Pin" and b.get("/pins").json()["items"][0]["value"] == "Ben Pin")
        check("presets stay apart", not a.get("/fx-presets").json()["eq"] and b.get("/fx-presets").json()["eq"][0]["name"] == "Ben EQ")
        time.sleep(0.5)
        heard_a = {it["id"]: it["listened"] for it in a.get("/library").json()["items"]}
        heard_b = {it["id"]: it["listened"] for it in b.get("/library").json()["items"]}
        check("listening stats stay apart", heard_b[t1["id"]] == 120 and heard_a[t1["id"]] == 0, (heard_a, heard_b))
        check("Stats tab answers for each", a.get("/stats?range=all").status_code == 200 and b.get("/stats?range=all").status_code == 200)

        # Shared lists.
        sh = b.post("/shares", json={"kind": "favorites", "ref": "", "title": "Ben Shares", "duration": "24h"}).json()
        check("Ben's Shared list starts from his Favorites", sh["track_ids"] == [t1["track_id"]], sh.get("track_ids"))
        check("Ann does not see Ben's Shared list", all(s["token"] != sh["token"] for s in a.get("/shares").json()["shares"]))
        r = a.patch(f"/shares/{sh['token']}", json={"end": True})
        check("Ann cannot end Ben's Shared list", r.status_code == 404, r.status_code)
        a.delete(f"/shares/{sh['token']}")
        check("Ann cannot remove Ben's Shared list", any(s["token"] == sh["token"] for s in b.get("/shares").json()["shares"]))
        check("a guest can open it", httpx.get(f"{base}/share/{sh['token']}/").status_code == 200)

        # Adjust (LIB-77): the whole picture behind a cut one is only for who may change it, and goes with a removed photo.
        import base64
        import io
        from PIL import Image
        def pic(colour, size):
            out = io.BytesIO()
            Image.new("RGB", size, colour).save(out, "JPEG")
            return base64.b64encode(out.getvalue()).decode()
        cut, full, fit = pic("red", (64, 64)), pic("red", (192, 64)), {"zoom": 1, "x": 16, "y": 50}
        whole = lambda c, kind, ident="": c.get("/pictures/full", params={"kind": kind, "id": ident})  # noqa: E731
        keep = lambda c, kind, ident="": c.put("/pictures/full", json={"kind": kind, "id": ident, "full_base64": full, "fit": fit})  # noqa: E731
        ben_id = b.get("/auth/status").json()["user"]["id"]
        for c, kind, ident, put in ((b, "playlist", ben_pl, lambda: b.patch(f"/playlists/{ben_pl}", json={"cover_base64": cut})),
                                    (b, "share", sh["token"], lambda: b.put(f"/shares/{sh['token']}/image", json={"cover_base64": cut})),
                                    (b, "me", "", lambda: b.put("/auth/picture", json={"cover_base64": cut}))):
            put().raise_for_status()
            check(f"{kind}: the whole picture is kept", keep(c, kind, ident).json() == {"kept": True} and whole(c, kind, ident).json()["fit"] == fit, whole(c, kind, ident).text[:100])
            got = whole(a, kind, ident)
            check(f"{kind}: not for another account", got.status_code == 404 or got.json()["full_base64"] is None, got.status_code)
            check(f"{kind}: nor changed by one", kind == "me" or keep(a, kind, ident).status_code == 404)
        b.put("/facets/album/Any/cover", json={"cover_base64": cut}).raise_for_status()
        check("a group's too", keep(b, "group", "album\nAny").json() == {"kept": True})
        a.patch(f"/auth/users/{ben_id}", json={"role": "listener"}).raise_for_status()
        check("a listener does not get or change a group's", whole(b, "group", "album\nAny").status_code == 404 and keep(b, "group", "album\nAny").status_code == 404)
        held = os.path.join(lib, ".ametone", "adjusted")
        n = len(os.listdir(held))
        b.put("/auth/picture", json={"cover_base64": None}).raise_for_status()
        check("a removed photo takes its whole picture along", len(os.listdir(held)) == n - 1 and whole(b, "me").json()["full_base64"] is None, os.listdir(held))

        # Signed out: nothing.
        c = httpx.Client(base_url=base, timeout=10)
        check("signed out gets no library", c.get("/library").status_code == 401)
    finally:
        srv.terminate()
        srv.wait(10)
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
