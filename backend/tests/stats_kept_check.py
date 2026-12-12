"""Library files that cannot be read are never written over (docs/plan.md, 2026-12-12: a stats file was). Starts its own
servers on a throwaway library: an unreadable, damaged, empty or missing stats file, the daily copies, the listens of the
last seconds at a stop, the same for another account's files, and the first admin's data when its role changes.

    python backend/tests/stats_kept_check.py        (project venv, ffmpeg; not as root)
"""
import glob, json, os, shutil, socket, subprocess, sys, tempfile, time
import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp(prefix="ametone-kept-")
lib, cache, keep = (os.path.join(tmp, d) for d in ("music", "cache", "keep"))
os.makedirs(lib)
base = os.path.join(lib, ".ametone")
sj = os.path.join(base, "stats", "stats.json")
failed, p, c = 0, None, None


def check(ok, what, detail=""):
    global failed
    failed += not ok
    print(("ok   " if ok else "FAIL ") + what + ("" if ok else f"  ({detail})"))


def start():
    global p, c
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_SETUP_CODE": "TEST2345", "AMETONE_NO_DEFAULT_PLUGINS": "1"}
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--port", str(port)], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    for _ in range(80):
        try:
            c.get("/config", timeout=1)
            return
        except httpx.HTTPError:
            time.sleep(0.3)
    raise SystemExit("the server did not start")


def stop():
    p.terminate()
    p.wait(20)


def token(name, pw):
    return {"authorization": "Bearer " + c.post("/auth/login", json={"name": name, "password": pw, "app": True}).json()["token"]}


def listened(h):
    r = c.get("/stats?range=all", headers=h).json()
    return round(r["listening"]["seconds"]), r["listening"]["plays"], r.get("notice")


def listen(h, seconds=600):
    t = c.get("/library", headers=h).json()["items"][0]
    c.post(f"/library/{t['id']}/played", headers=h)
    c.post("/stats/listen", headers=h, json={"track_id": t["track_id"], "seconds": seconds, "played": True, "source": "device"}).raise_for_status()


def back():
    """The library as it was saved, so each case starts the same."""
    for f in glob.glob(lib + "/.ametone/**/*", recursive=True):
        if os.path.isfile(f):
            os.chmod(f, 0o600)
    shutil.rmtree(lib); shutil.copytree(keep, lib); shutil.rmtree(cache, ignore_errors=True)


try:
    start()
    A = {"authorization": "Bearer " + c.post("/auth/setup", json={"name": "first", "password": "first-pass-1", "app": True, "code": "TEST-2345"}).json()["token"]}
    time.sleep(1.1)
    bob = c.post("/auth/users", headers=A, json={"name": "second", "password": "second-pass", "role": "admin"}).json()
    f = os.path.join(tmp, "a.mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=f=440:d=2", f], check=True)
    with open(f, "rb") as fh:
        c.post("/library/upload", headers=A, data={"meta": json.dumps({"video_id": "v", "filename_base": "One", "meta": {"title": "One", "artist": "T"}})}, files={"audio": ("a.mp3", fh)}).raise_for_status()
    B = token("second", "second-pass")
    bid = next(u["id"] for u in c.get("/auth/users", headers=A).json()["users"] if u["name"] == "second")
    aid = next(u["id"] for u in c.get("/auth/users", headers=A).json()["users"] if u["name"] == "first")
    listen(A); listen(A); listen(B, 300)
    c.patch(f"/library/{c.get('/library', headers=B).json()['items'][0]['id']}/favorite", headers=B, json={"favorite": True})
    stop(); start()
    check(listened(A)[:2] == (1200, 2) and listened(B)[:2] == (300, 1), "a stop right after a listen loses nothing", (listened(A), listened(B)))
    copies = [os.path.basename(x) for x in glob.glob(base + "/stats/copies/*")]
    check(len(copies) == 2, "the day's copies are made, one per account", copies)
    stop(); shutil.copytree(lib, keep)

    raw = open(sj, "rb").read()
    for what, spoil in (("without read permission", lambda: os.chmod(sj, 0)), ("cut short", lambda: open(sj, "r+b").truncate(len(raw) // 2)),
                        ("of zero bytes", lambda: open(sj, "wb").close()), ("with other content", lambda: open(sj, "w").write('{"days": [], "tracks": 3}'))):
        back(); spoil(); was = os.path.getsize(sj); start()
        s, n, note = listened(A)
        aside = glob.glob(base + "/stats/stats.unreadable-*.json")
        check((s, n) == (1200, 2) and note and note["restored"], f"a stats file {what}: the copy goes on", (s, n, note))
        listen(A); stop()
        check(len(aside) == 1 and os.path.getsize(aside[0]) == was, "  and the old file is kept as it was", aside)
        check(json.load(open(sj))["tracks"] and round(sum(d["s"] for d in json.load(open(sj))["days"].values())) == 1800, "  and the next listen adds to it")

    back(); shutil.rmtree(base + "/stats/copies"); open(sj, "w").close(); start()
    s, n, note = listened(A)
    check(s == 0 and note and not note["restored"], "without a copy it starts over and says so", (s, n, note))
    stop()
    check(sum(t["p"] for t in json.load(open(sj))["tracks"].values()) == 2, "  with the plays the tracks remember")
    back(); os.remove(sj); start()
    check(listened(A)[:2] == (1200, 2) and listened(A)[2] is None, "a missing file goes on from the copy, silently")
    stop()
    back(); d = json.load(open(sj)); d["days"], d["tracks"] = {}, {}; json.dump(d, open(sj, "w")); start(); time.sleep(6); stop()
    check(sum(t["p"] for t in json.load(open(sj))["tracks"].values()) == 2, "a file without tracks gets their plays back")

    back(); u = f"{base}/users/{bid}.json"; open(u, "w").write('{"favorites": ["v'); start()
    c.get("/library", headers=B); listen(B); stop()
    check(len(glob.glob(f"{base}/users/{bid}.unreadable-*.json")) == 1, "another account's damaged file is kept aside too")

    back(); os.chmod(sj, 0); os.chmod(base + "/stats", 0o555); start(); listen(A); time.sleep(6); stop()
    os.chmod(base + "/stats", 0o755); os.chmod(sj, 0o600)
    check(open(sj, "rb").read() == raw, "a file that cannot even be renamed is left alone")

    back(); start()
    check(c.patch(f"/auth/users/{aid}", headers=B, json={"role": "editor"}).status_code == 200, "the first admin becomes an editor")
    check(listened(A)[:2] == (1200, 2) and listened(B)[:2] == (300, 1), "  both accounts keep their own stats", (listened(A), listened(B)))
    fav = lambda h: [bool(t["favorite"]) for t in c.get("/library", headers=h).json()["items"]]  # noqa: E731
    check(fav(A) == [False] and fav(B) == [True], "  and their own Favorites", (fav(A), fav(B)))
    check(c.delete(f"/auth/users/{aid}", headers=B).status_code == 200 and listened(B)[:2] == (300, 1) and fav(B) == [True], "  also when the first admin's account is removed")
    stop()
finally:
    if p and p.poll() is None:
        stop()
    os.path.isdir(base + "/stats") and os.chmod(base + "/stats", 0o755)
    shutil.rmtree(tmp, ignore_errors=True)
print("all ok" if not failed else f"{failed} failed")
sys.exit(bool(failed))
