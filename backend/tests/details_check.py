"""LIB-75, LIB-76: Search Details (one song, several in a list that waits, kept over a restart, saved only on Save) and History
(who changed what, 10 saves). The sources are a stand-in (details_sources.py). Needs ffmpeg.
Usage: python backend/tests/details_check.py"""
import io
import json
import os
import subprocess
import sys
import tempfile
import time

import details_sources as stand

root = tempfile.mkdtemp(prefix="ametone-details-")
music = os.path.join(root, "music")
os.environ.update(SAVE_DIRECTORY=music, CACHE_DIRECTORY=os.path.join(root, "cache"), AMETONE_AUTH="off", AMETONE_NO_DEFAULT_PLUGINS="1", LIBRARY_WRITE_DELAY="0", **stand.env(stand.start()))
os.makedirs(music)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from fastapi.testclient import TestClient  # noqa: E402
from ametone.app import app  # noqa: E402
from ametone import __version__  # noqa: E402
from ametone.details import pending, sources  # noqa: E402

failed = 0
stand.LENGTH["s"] = 3


def check(good, text):
    global failed
    print(("ok   " if good else "FAIL ") + str(text))
    failed += not good


def until(fn, s=20):
    end = time.monotonic() + s
    while time.monotonic() < end:
        got = fn()
        if got:
            return got
        time.sleep(0.05)
    return None


def tune(title, artist="Me", **more):
    p = os.path.join(root, title + ".mp3")
    tags = [x for k, v in {"title": title, "artist": artist, **more}.items() for x in ("-metadata", f"{k}={v}")]
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=duration=3", *tags, p], check=True)
    with open(p, "rb") as fh:
        return (title + ".mp3", io.BytesIO(fh.read()), "audio/mpeg")


with TestClient(app, base_url="http://localhost") as c:
    get = lambda p, **q: c.get(p, params=q).json()  # noqa: E731
    names = ["Good One", "Good Two", "Longer Song", "Other Song", "Unknown Song", "Busy Song"]
    r = c.post("/library/import", files=[("files", tune(n, **({"genre": "Rock"} if n == "Good Two" else {}))) for n in names])
    check(r.status_code == 200, "songs imported")
    ids = {t["title"]: t["id"] for t in get("/library")["items"]}
    check(set(names) <= set(ids), f"listed: {sorted(ids)}")
    track = lambda n: get(f"/library/{ids[n]}")  # noqa: E731

    print("-- one song")

    def search(**song):
        jid = c.post("/details/search", json=song).json()["id"]
        return until(lambda: (lambda s: s if s["result"] else None)(get(f"/details/search/{jid}")))

    s = search(title="Good One", artists=["Me"], length=3, track=ids["Good One"])
    f = s["result"]
    a = f["answers"]
    check(f["state"] == "good" and s["done"] == 3 and not f["failed"], f"fits: {f['state']} {f['why']}")
    from ametone.details import find
    early, end = [], []
    find.look_up({"title": "Early Song", "artists": ["Me"], "length": 3}, end.append, now=True, so_far=lambda r: early.append(list(r["answers"])))
    until(lambda: end)
    check(s["so_far"] is None and early[0] == ["Title", "Artist", "Album", "Year"] and "Cover" in end[0]["answers"], f"the first answer comes before the rest: {early[0]}")
    check(a["Album"][0]["v"] == ["Found Album"] and a["Year"][0]["v"] == "2001" and a["Genre"][0]["v"] == ["Electronic", "House"], "album, year, genres")
    check(a["Composer"][0]["s"] == ["MusicBrainz", "Wikidata"] and a["Instrument"][0]["v"] == ["Piano"] and a["Label"][0]["v"] == ["Found Label"], "the same answer of two sources is one")
    check(a["Cover"][0]["w"] == 900 and not a["Cover"][0]["same"] and c.get("/details/cover/" + a["Cover"][0]["v"]).json()["thumbnail_base64"], "the picture, in full too")
    check([m["album"] for m in f["matches"]] == ["Found Album", "Second Album"], "other matches")
    check(search(title="Good One", artists=["Me"], length=3, match=f["matches"][1])["result"]["match"]["album"] == "Second Album", "a picked match is used")
    check(search(title="Longer Song", artists=["Me"], length=3)["result"]["why"] == "The match is 30 seconds longer", "a longer match is said")
    check(search(title="Other Song", artists=["Me"], length=3)["result"]["why"] == "The match has another artist", "another artist is said")
    check(search(title="Unknown Song", artists=["Me"])["result"]["state"] == "none", "nothing found")
    check(search(title="", q="any words")["result"]["match"]["title"] == "any words", "typed words")
    check(c.post("/details/search", json={"title": " "}).status_code == 422, "no title is refused")
    check({x[3] for x in stand.ASKED} == {f"Ametone/{__version__} (https://github.com/sadigaxund/Ametone)"}, "the sources hear only the app's name, version and page")
    check(c.get("/details/cover/..%2f..%2fx").status_code == 404 and c.get("/details/search/none").status_code == 404, "unknown ids")

    print("-- a source that fails, one that is busy")
    stand.FAIL.add("wd")
    r = search(title="Good One", artists=["Me"], length=3)["result"]
    check(r["failed"] == ["Wikidata"] and r["answers"]["Album"], "the others still answer")
    stand.FAIL.add("mb")
    check(search(title="Good One", artists=["Nobody"], length=3)["result"]["why"] == "No source answered", "none answered is said")
    stand.FAIL.clear()
    stand.BUSY["n"] = 3
    r = search(title="Busy Song", artists=["Me"], length=3)["result"]
    check(r["state"] == "good" and not r["failed"], "busy is waited out")

    print("-- several songs")
    want = [ids[n] for n in ("Good One", "Good Two", "Longer Song", "Unknown Song")]
    st = c.post("/details/pending", json={"ids": want}).json()
    check(st["added"] == 4 and st["ids"] == want, "they join the list")
    check(c.post("/details/pending", json={"ids": want + [ids["Other Song"]]}).json()["added"] == 1, "a second search joins it, each song once")
    st = until(lambda: (lambda s: s if not s["waiting"] else None)(get("/details/pending")))
    by = {i["id"]: i for i in st["items"]}
    check([by[ids[n]]["state"] for n in ("Good One", "Good Two", "Longer Song", "Unknown Song", "Other Song")] == ["good", "good", "check", "none", "check"], "sorted into good, check, none")
    check(by[ids["Good One"]]["on"] and not by[ids["Longer Song"]]["on"], "only good ones are ticked")
    check(track("Good One")["year"] in (None, "", 0) and track("Good Two")["genres"] == ["Rock"], "nothing is saved yet")
    rev = st["rev"]
    st = c.post("/details/pending/choose", json={"ids": [ids["Longer Song"]], "on": True, "picks": {"mode": "replace"}, "since": rev}).json()
    check([i["id"] for i in st["items"]] == [ids["Longer Song"]] and st["items"][0]["picks"] == {"mode": "replace"}, "a choice is kept, only it is sent")
    check(c.post("/details/pending/choose", json={"mode": "add"}).json()["mode"] == "add" and c.post("/details/pending/choose", json={"mode": "x"}).json()["mode"] == "add", "the way of saving")
    pending._write()
    kept = json.load(open(os.path.join(root, "cache", "details-pending.json")))
    check(len(kept[""]["items"]) == 5, "kept on disk")

    print("-- over a restart")
    kept[""]["items"][0]["state"] = "searching"
    json.dump(kept, open(os.path.join(root, "cache", "details-pending.json"), "w"))
    pending._lists.clear()
    pending.init(os.path.join(root, "cache"))
    st = until(lambda: (lambda s: s if not s["waiting"] else None)(get("/details/pending")))
    check(len(st["ids"]) == 5 and all(i["state"] in ("good", "check", "none") for i in st["items"]), "the list is there, what was cut off is asked again")

    print("-- saved")
    c.patch(f"/library/{ids['Good Two']}", json={"year": "1999"})
    cover = by[ids["Good One"]]["found"]["answers"]["Cover"][0]["v"]
    st = c.post("/details/pending/save", json={"items": [
        {"id": ids["Good One"], "payload": {"year": "2001", "albums": ["Found Album"], "base": {"year": "", "albums": []}}, "cover": cover},
        {"id": ids["Good Two"], "payload": {"genres": ["Rock", "House"], "base": {"genres": ["Rock"]}}}]}).json()
    check(set(st["ids"]) <= {ids["Good One"], ids["Good Two"]}, "the rest of the list goes")
    check(until(lambda: not get("/details/pending")["ids"]), "the list is empty when all are in")
    t = track("Good One")
    check(str(t["year"]) == "2001" and t["albums"] == ["Found Album"], "saved")
    check(c.get(f"/library/{ids['Good One']}/cover").content[:2] == b"\xff\xd8", "with its picture")
    check(sorted(track("Good Two")["genres"]) == ["House", "Rock"] and str(track("Good Two")["year"]) == "1999", f"an edit made meanwhile stays: {track('Good Two')['genres']} {track('Good Two')['year']}")

    print("-- stop and discard")
    gap, sources.MB.gap = sources.MB.gap, 40
    c.post("/details/pending", json={"ids": want})
    until(lambda: any(i["state"] == "searching" for i in get("/details/pending")["items"]) or len(stand.ASKED) > 0, 1)
    st = c.post("/details/pending/stop", json={}).json()
    check(len(st["ids"]) < 4, f"stopped: {len(st['ids'])} left")
    sources.MB.gap = gap
    check(c.post("/details/pending/discard", json={}).json()["ids"] == [], "discarded")
    check(c.post("/details/pending/nothing", json={}).status_code == 404, "an unknown action")

    print("-- tag names")
    check(c.put("/details/names", json={"detail": "Label", "name": "Record Label"}).json()["names"] == {"Label": "Record Label"}, "remembered")
    check(get("/details/names")["names"] == {"Label": "Record Label"} and c.put("/details/names", json={"detail": "Label", "name": "Label"}).json()["names"] == {}, "and forgotten")

    print("-- history")
    h = get(f"/library/{ids['Good One']}/history")["items"]
    fields = {w["field"]: w for w in h[0]["what"]}
    check(h[0]["who"] == "Search Details" and {"year", "albums", "cover"} <= set(fields), f"says how: {h[0]['who']} {sorted(fields)}")
    check(fields["albums"] == {"field": "albums", "old": [], "new": ["Found Album"]}, "old and new")
    i = ids["Busy Song"]
    c.patch(f"/library/{i}", json={"title": "Busy Song"})
    check(get(f"/library/{i}/history")["items"] == [], "a save without a change is none")
    for n in range(12):
        c.patch(f"/library/{i}", json={"year": str(2000 + n), "custom_tags": [{"key": "Mood", "value": f"M{n}"}]})
    h = get(f"/library/{i}/history")["items"]
    check(len(h) == 10 and str(h[0]["what"][0]["new"]) == "2011", "the last 10, newest first")
    check(any(w["field"] == "custom:Mood" and w["old"] == ["M10"] and w["new"] == ["M11"] for w in h[0]["what"]), f"custom tags too: {h[0]['what']}")
    r = c.post("/library/batch-edit", json={"op": "rename_key", "key": "Mood", "new_key": "Feeling"})
    h2 = get(f"/library/{i}/history")["items"]
    check(r.status_code == 200 and h2[0]["who"] == "Batch Edit" and {w["field"] for w in h2[0]["what"]} == {"custom:Mood", "custom:Feeling"}, f"a batch edit says so: {h2[0]}")
    check("history" not in track("Busy Song"), "not sent with the track")
print("ALL PASSED" if not failed else f"FAILED ({failed})")
sys.stdout.flush()
os._exit(bool(failed))
