"""Shared lists are copies; the ones with Keep Up to Date follow their source (SHR-02, SHR-16, SHR-28).

Usage (own throwaway server): python backend/tests/share_follow_check.py   (ffmpeg; about 20 s)"""
import base64
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

import httpx
from PIL import Image

from accounts_check import ROOT, free_port

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


def picture(color) -> str:
    buf = io.BytesIO()
    Image.new("RGB", (200, 200), color).save(buf, "JPEG")
    return base64.b64encode(buf.getvalue()).decode()


def color_of(r) -> str:
    """The strongest channel of an answered picture, or "" for none."""
    if r.status_code != 200:
        return ""
    px = Image.open(io.BytesIO(r.content)).convert("RGB").getpixel((50, 50))
    return "rgb"[px.index(max(px))]


RED, GREEN, BLUE = picture((200, 20, 20)), picture((20, 200, 20)), picture((20, 20, 200))


class Server:
    def __init__(self, lib, cache):
        self.port = free_port()
        self.base = f"http://127.0.0.1:{self.port}"
        self.env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_SETUP_CODE": "TEST2345",
                    "AMETONE_NO_DEFAULT_PLUGINS": "1"}

    def start(self):
        self.p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(self.port)],
                                  env=self.env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(60):
            try:
                return httpx.get(self.base + "/config", timeout=1)
            except httpx.HTTPError:
                time.sleep(0.5)

    def stop(self):
        self.p.terminate()
        self.p.wait(20)


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-follow-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    mp3 = os.path.join(tmp, "a.mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=f=440:d=2", mp3], check=True)
    srv = Server(lib, cache)
    srv.start()
    a, b, guest = (httpx.Client(base_url=srv.base, timeout=30) for _ in range(3))
    try:
        a.post("/auth/setup", json={"name": "ann", "password": "password-ann", "code": "TEST-2345"}).raise_for_status()
        a.post("/auth/users", json={"name": "ben", "password": "password-ben", "role": "editor"}).raise_for_status()
        b.post("/auth/login", json={"name": "ben", "password": "password-ben"}).raise_for_status()
        for n, (title, artist, mood, sub) in enumerate((("One", "Élan", "Calm", ""), ("Two", "Zed", "Calm;Night", "b"), ("Three", "eagle", "", "a"), ("Four", "Zed", "Night", ""))):
            meta = {"video_id": f"tone{n}", "filename_base": f"{title} - {artist}", "meta": {"title": title, "artist": artist, "subtitle": sub, "delimiter": ";", "custom_tags": [{"key": "Nr", "value": str(12 - n) if mood else "2"}] + ([{"key": "Mood", "value": mood}] if mood else [])}}
            a.post("/library/upload", data={"meta": json.dumps(meta)}, files={"audio": ("a.mp3", open(mp3, "rb"))}).raise_for_status()
        lib_ = {it["title"]: it for it in a.get("/library").json()["items"]}
        T = {k: it["track_id"] for k, it in lib_.items()}
        names = {v: k for k, v in T.items()}

        def mine(c, token):
            return next(s for s in c.get("/shares").json()["shares"] if s["token"] == token)

        def has(c, token):
            return [names[t] for t in mine(c, token)["track_ids"]]

        def info(token):
            return guest.get(f"/share/{token}/api/info").json()

        def share(c, **kw):
            r = c.post("/shares", json={"duration": "24h", "title": "X", "ref": "", **kw})
            r.raise_for_status()
            return r.json()

        # A copy: nothing of the source reaches it later.
        pl = a.post("/playlists", json={"name": "Drive", "cover_base64": RED}).json()["id"]
        for t in ("One", "Two"):
            a.post(f"/playlists/{pl}/tracks", json={"track_id": T[t]})
        copy = share(a, kind="playlist", ref=pl, title="Drive")
        live = share(a, kind="playlist", ref=pl, title="Drive", follow=True)
        check("a share can keep up from the start", live["follow"] and live["can_follow"] and not copy["follow"], live)
        check("both show the playlist's picture", color_of(a.get(f"/shares/{copy['token']}/image")) == "r" and color_of(a.get(f"/shares/{live['token']}/image")) == "r")
        a.post(f"/playlists/{pl}/tracks", json={"track_id": T["Three"]})
        a.patch(f"/playlists/{pl}", json={"name": "Night Drive", "cover_base64": GREEN, "track_ids": [T["Three"], T["One"], T["Two"]]})
        check("the copy keeps its tracks", has(a, copy["token"]) == ["One", "Two"], has(a, copy["token"]))
        check("the copy keeps its picture", color_of(a.get(f"/shares/{copy['token']}/image")) == "r")
        check("the other has the new tracks and order", has(a, live["token"]) == ["Three", "One", "Two"], has(a, live["token"]))
        now = mine(a, live["token"])
        check("and the new name", now["title"] == "Night Drive", now["title"])
        check("and the new picture, at a new address", color_of(a.get(f"/shares/{live['token']}/image")) == "g" and now["copy_v"] != live["copy_v"])
        i = info(live["token"])
        check("a guest sees the same", [x["title"] for x in i["items"]] == ["Three", "One", "Two"] and i["title"] == "Night Drive" and i["follow"] is True, i)
        check("the guest's picture too", color_of(guest.get(f"/share/{live['token']}/api/playlist-cover")) == "g")
        a.patch(f"/playlists/{pl}", json={"track_ids": [T["One"], T["Two"], T["Three"]]})
        time.sleep(5.5)
        check("a guest alone brings it up to date", [x["title"] for x in info(live["token"])["items"]] == ["One", "Two", "Three"])
        for what, body in (("tracks added", {"add": [T["Four"]]}), ("tracks removed", {"remove": [T["One"]]}), ("a new order", {"track_ids": [T["Two"]]}), ("a new name", {"title": "Mine"})):
            check(f"a list that keeps up refuses {what}", a.patch(f"/shares/{live['token']}", json=body).status_code == 400)
        check("and its own picture", a.put(f"/shares/{live['token']}/image", json={"cover_base64": BLUE}).status_code == 400)
        check("its options can change", a.patch(f"/shares/{live['token']}", json={"allow_save": True}).json()["allow_save"] is True)

        # The copy's own picture, and Reset.
        a.put(f"/shares/{copy['token']}/image", json={"cover_base64": BLUE})
        check("a list's own picture", color_of(a.get(f"/shares/{copy['token']}/image")) == "b")
        moved = a.patch(f"/shares/{copy['token']}", json={"slug": "drive-copy"}).json()["token"]
        check("the pictures move with a new address", color_of(a.get(f"/shares/{moved}/image")) == "b")
        a.put(f"/shares/{moved}/image", json={"cover_base64": None})
        check("Reset goes back to the copied picture", color_of(a.get(f"/shares/{moved}/image")) == "r")

        # Switched on and off in Edit.
        on = a.patch(f"/shares/{moved}", json={"follow": True}).json()
        check("switched on later it becomes the source", [names[t] for t in on["track_ids"]] == ["One", "Two", "Three"] and on["title"] == "Night Drive", on)
        a.delete(f"/playlists/{pl}/tracks/{T['One']}")
        off = a.patch(f"/shares/{moved}", json={"follow": False, "title": "Stays"}).json()
        check("switched off it stays as it is at that moment", [names[t] for t in off["track_ids"]] == ["Two", "Three"] and off["title"] == "Stays" and not off["follow"], off)
        a.post(f"/playlists/{pl}/tracks", json={"track_id": T["Four"]})
        check("and does not change after that", has(a, moved) == ["Two", "Three"], has(a, moved))

        # Dynamic, ordered as the page orders it.
        # Equal ones stay in the library's order (two uploads of the same second may stand either way).
        at = [it["title"] for it in a.get("/library").json()["items"]]
        zeds, bare = sorted(["Four", "Two"], key=at.index), sorted(["Four", "One"], key=at.index)
        for field, direction, want in (("artist", "asc", ["Three", "One", *zeds]), ("subtitle", "desc", ["Two", "Three", *bare]), ("subtitle", "asc", ["Three", "Two", *bare]), ("Nr", "asc", ["Three", "Four", "Two", "One"])):
            d = a.post("/playlists", json={"name": "Smart", "kind": "dynamic", "filters": [], "sort": {"field": field, "dir": direction}}).json()["id"]
            got = [names[t] for t in share(a, kind="playlist", ref=d)["track_ids"]]
            check(f"a dynamic playlist by {field} {direction}", got == want, got)

        # A Browse group by the server's own rule.
        mood = share(a, kind="group", ref="mood\0Night", title="Night", follow=True)
        check("a group of a custom tag, whatever its capitals", sorted(has(a, mood["token"])) == ["Four", "Two"], has(a, mood["token"]))
        a.patch(f"/library/{lib_['One']['id']}", json={"custom_tags": [{"key": "Mood", "value": "Night"}]}).raise_for_status()
        check("a track that gets the tag joins", "One" in has(a, mood["token"]), has(a, mood["token"]))
        a.put("/facets/artist/Zed/cover", json={"cover_base64": RED}).raise_for_status()
        zed = share(a, kind="group", ref="artist\0Zed", title="Zed")
        one = share(a, kind="track", ref=T["Four"], title="Four")
        a.put("/facets/artist/Zed/cover", json={"cover_base64": GREEN}).raise_for_status()
        check("an artist's picture is copied", color_of(a.get(f"/shares/{zed['token']}/image")) == "r")
        check("a track's too", color_of(a.get(f"/shares/{one['token']}/image")) == "r")
        check("one track has nothing to keep up with", not one["can_follow"] and a.patch(f"/shares/{one['token']}", json={"follow": True}).status_code == 400)

        # Picked tracks, and Favorites of an account that is not the first.
        picked = share(a, kind="tracks", title="Picked", track_ids=[T["Four"], T["One"], "nothing"])
        check("picked tracks, in their order", has(a, picked["token"]) == ["Four", "One"] and not picked["can_follow"], picked)
        a.patch(f"/library/{lib_['One']['id']}/favorite", json={"favorite": True})
        b.patch(f"/library/{lib_['Two']['id']}/favorite", json={"favorite": True})
        fav = share(b, kind="favorites", title="Favorites", follow=True)
        check("Ben's Favorites, not Ann's", has(b, fav["token"]) == ["Two"], has(b, fav["token"]))
        b.patch(f"/library/{lib_['Three']['id']}/favorite", json={"favorite": True})
        time.sleep(5.5)
        check("a guest sees what Ben hearts later", sorted(x["title"] for x in info(fav["token"])["items"]) == ["Three", "Two"])
        check("Favorites has no picture (the heart)", a.get(f"/shares/{fav['token']}/image").status_code == 404 and info(fav["token"])["has_cover"] is False)

        # The source goes.
        before = has(a, live["token"])
        a.delete(f"/playlists/{pl}").raise_for_status()
        gone = mine(a, live["token"])
        check("the playlist deleted: a plain copy with its last tracks", has(a, live["token"]) == before and not gone["follow"] and not gone["can_follow"], gone)
        check("name and picture stay", gone["title"] == "Night Drive" and color_of(a.get(f"/shares/{live['token']}/image")) == "g")
        check("and it can be changed again", a.patch(f"/shares/{live['token']}", json={"add": [T["One"]], "title": "Mine Now"}).status_code == 200)

        # Unresolved: out of new links, hidden from guests where it was, back at its place once resolved.
        four, sid = lib_["Four"]["id"], T["Four"]
        pl2 = a.post("/playlists", json={"name": "Aside"}).json()["id"]
        for t in ("One", "Four", "Two"):
            a.post(f"/playlists/{pl2}/tracks", json={"track_id": T[t]})
        a.patch(f"/library/{four}/favorite", json={"favorite": True})
        kept, follows = share(a, kind="playlist", ref=pl2), share(a, kind="playlist", ref=pl2, follow=True)

        def seen(token):
            return [x["title"] for x in info(token)["items"]]

        check("before: guests see all three", seen(kept["token"]) == seen(follows["token"]) == ["One", "Four", "Two"])
        a.post("/library/set-aside", json={"ids": [four]}).raise_for_status()
        time.sleep(5.5)
        check("set aside: hidden from guests", seen(kept["token"]) == seen(follows["token"]) == ["One", "Two"], seen(kept["token"]))
        check("its audio too", guest.get(f"/share/{kept['token']}/api/audio/{four}").status_code == 404)
        check("the copy keeps its place", has(a, kept["token"]) == ["One", "Four", "Two"])
        check("new links leave it out", has(a, share(a, kind="playlist", ref=pl2)["token"]) == ["One", "Two"]
              and "Four" not in has(a, share(a, kind="favorites")["token"])
              and "Four" not in has(a, share(a, kind="group", ref="artist\0Zed", track_ids=[T["Two"], sid])["token"])
              and has(a, share(a, kind="tracks", track_ids=[sid, T["One"]])["token"]) == ["One"])
        for what, r in (("a link of it alone", a.post("/shares", json={"duration": "24h", "title": "X", "kind": "track", "ref": sid})),
                        ("adding it to a link", a.patch(f"/shares/{kept['token']}", json={"add": [sid]})),
                        ("adding it to a playlist", b.post(f"/playlists/{b.post('/playlists', json={'name': 'B'}).json()['id']}/tracks", json={"track_id": sid})),
                        ("a Favorite", b.patch(f"/library/{four}/favorite", json={"favorite": True}))):
            check(f"refused: {what}", r.status_code == 409 and "Unresolved" in r.json()["detail"], r.text)
        late = b.post("/changes", json={"changes": [{"id": "x1", "kind": "favorite", "track": sid, "favorite": True, "at": "2026-01-01T00:00:00Z"}]}).json()
        check("a Favorite made earlier, while away, is taken", late["results"][0]["status"] == 200, late)
        a.post("/library/resolve", json={"ids": [four]}).raise_for_status()
        time.sleep(5.5)
        check("resolved: back at its place", seen(kept["token"]) == seen(follows["token"]) == ["One", "Four", "Two"], seen(follows["token"]))
        check("and still a Favorite", next(it for it in a.get("/library").json()["items"] if it["id"] == four)["favorite"])

        # A link from before this version, its source changed meanwhile, gets its copy once.
        srv.stop()
        path = os.path.join(lib, ".ametone", "shares.json")
        doc = json.load(open(path))
        for s in doc["shares"]:
            if s["token"] == zed["token"]:
                s.pop("copy_of"), s.pop("copy_v"), s.pop("follow", None)
        json.dump(doc, open(path, "w"))
        os.remove(os.path.join(lib, ".ametone", "shares", f"{zed['token']}-copy.jpg"))
        srv.start()
        check("an older link gets its copy once", color_of(guest.get(f"/share/{zed['token']}/api/playlist-cover")) == "g")
        a.put("/facets/artist/Zed/cover", json={"cover_base64": BLUE}).raise_for_status()
        check("and keeps it", color_of(a.get(f"/shares/{zed['token']}/image")) == "g")
        check("a list that keeps up still does after a restart", mine(a, mood["token"])["follow"])
        a.delete(f"/shares/{zed['token']}")
        check("a removed link takes its pictures along", not [f for f in os.listdir(os.path.join(lib, ".ametone", "shares")) if f.startswith(zed["token"])])
    finally:
        srv.stop()
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
