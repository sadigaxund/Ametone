"""A server start keeps every track's number (docs/plan.md, 2026-12-12): pages that stay open and the apps' remembered
lists use them. Also: a deleted file and a deleted playlist leave the index, and an audio address with an older number
finds its track by `t`, never another one. Starts its own server on a throwaway library.

    python backend/tests/restart_ids_check.py        (project venv, ffmpeg)
"""
import json, os, shutil, socket, subprocess, sys, tempfile, time
import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp(prefix="ametone-ids-")
lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
os.makedirs(lib)
failed = 0


def check(ok, what):
    global failed
    failed += not ok
    print(("ok   " if ok else "FAIL ") + what)


def start():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1", "LIBRARY_WRITE_DELAY": "0"}
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--port", str(port)], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    for _ in range(80):
        try:
            c.get("/config", timeout=1)
            return p, c
        except httpx.HTTPError:
            time.sleep(0.3)
    raise SystemExit("the server did not start")


def stop(p):
    p.terminate()
    p.wait(20)


p = None
try:
    p, c = start()
    for i, n in enumerate(("One", "Two", "Three")):
        f = os.path.join(tmp, f"{i}.mp3")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"sine=f={300 + i * 100}:d={i + 1}", f], check=True)
        with open(f, "rb") as fh:
            c.post("/library/upload", data={"meta": json.dumps({"video_id": f"vid{i}", "filename_base": n, "meta": {"title": n, "artist": "T"}})}, files={"audio": ("a.mp3", fh)}).raise_for_status()
    rows = lambda: {t["title"]: t for t in c.get("/library").json()["items"]}  # noqa: E731
    first = rows()
    pl = c.post("/playlists", json={"name": "Keep", "kind": "manual"}).json()
    gone = c.post("/playlists", json={"name": "Gone", "kind": "manual"}).json()
    ids = {k: t["id"] for k, t in first.items()}
    stop(p); p, c = start()
    check({k: t["id"] for k, t in rows().items()} == ids, "a restart keeps every track's number")
    c.post("/library/rebuild").raise_for_status()
    check({k: t["id"] for k, t in rows().items()} == ids, "Rebuild keeps them too")
    plan = c.get("/cache-plan?budget_gb=1").json()["tracks"]
    check({t["track_id"] for t in plan} == {t["track_id"] for t in first.values()}, "the cache plan names its tracks by track_id")

    stop(p)
    os.remove(os.path.join(lib, first["Two"]["rel_path"]))
    os.remove(os.path.join(lib, ".ametone", "playlists", f"{gone['id']}.json"))
    p, c = start()
    now = rows()
    check({k: t["id"] for k, t in now.items()} == ids and [k for k, t in now.items() if t.get("missing")] == ["Two"], "a track whose file was deleted while stopped stays, marked, and every number with it (LIB-59)")
    check([x["id"] for x in c.get("/playlists").json()["items"]] == [pl["id"]], "a playlist without its file leaves too")

    three = first["Three"]
    size = os.path.getsize(os.path.join(lib, three["rel_path"]))
    r = c.get(f"/library/9999/audio?t={three['track_id']}")
    check(r.status_code == 200 and len(r.content) == size, "an older number with the track's id plays that track")
    r = c.get(f"/library/{ids['One']}/audio?t={three['track_id']}")
    check(r.status_code == 200 and len(r.content) == size, "a number that is another track's now plays the one meant")
    check(c.get(f"/library/{ids['One']}/audio?t={first['Two']['track_id']}").status_code == 404, "a track that is gone is gone, never another one")
    check(c.get(f"/library/{ids['One']}/audio").status_code == 200, "without t the number alone decides, as before")

    stop(p); shutil.rmtree(cache); p, c = start()
    check(set(rows()) == {"One", "Two", "Three"} and rows()["Two"].get("missing"), "a wiped cache folder rebuilds the index")
finally:
    if p and p.poll() is None:
        stop(p)
    shutil.rmtree(tmp, ignore_errors=True)
print("all ok" if not failed else f"{failed} failed")
sys.exit(bool(failed))
