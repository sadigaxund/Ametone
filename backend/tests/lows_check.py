"""
Checks for the smaller hardening fixes of 2026-12-09: picture answers for signed-in pages are never cacheable by a
shared cache; listens for tracks the library does not have add no per-track keys; sign-in throttle marks; one first
admin; an unknown name takes as long as a wrong password; the password hash cost (older hashes upgraded at sign-in);
a browser sign-in answers without the token; the API pages only on request; media keys hidden in the access log; /search not from a page link; the library folder only for admins and no folder paths in errors; long share addresses and a limit on guessing them; files sharing a quick print never taken for each other; discovery skips links leaving the library; pairing codes end with a password change; plugin names never pip options; backslashes in searches; the page CSP. Runs on throwaway folders and its own server; nothing of yours is touched.

Usage: python backend/tests/lows_check.py   (project venv or /usr/bin/python3 with the deps; about half a minute)
"""
import os
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time

import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
TMP = tempfile.mkdtemp(prefix="ametone-lows-")
# The same folders in this process (config.plain_paths) and in the server it starts.
os.environ["SAVE_DIRECTORY"] = os.path.join(TMP, "music")
os.environ["CACHE_DIRECTORY"] = os.path.join(TMP, "cache")
os.environ["AMETONE_NO_DEFAULT_PLUGINS"] = "1"
os.makedirs(os.environ["SAVE_DIRECTORY"], exist_ok=True)
PW = "correct-horse-battery"
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


def cache_headers():
    """Only a Shared list's guest answers (routes/share.py) may be cached by Cloudflare or another shared cache."""
    routes = os.path.join(ROOT, "ametone", "routes")
    bad = []
    for f in sorted(os.listdir(routes)):
        if f.endswith(".py") and f != "share.py":
            text = open(os.path.join(routes, f)).read()
            bad += [f"{f}: {m}" for m in re.findall(r'"Cache-Control":\s*"(public[^"]*)"', text)]
    check("signed-in pictures say private, not public", not bad, bad)


def throttle_marks():
    from ametone import throttle
    throttle.reset()
    right = throttle.begin("198.51.100.9", "name:x")
    time.sleep(0.01)
    throttle.begin("198.51.100.9", "name:x")  # a wrong try sent meanwhile
    throttle.succeeded("198.51.100.9", "name:x", right)
    left = throttle._addr.get("198.51.100.9", [])
    check("a right password removes its own mark, not a later wrong try's", len(left) == 1 and left[0] != right, left)
    throttle.reset()


def accounts():
    from ametone import auth
    d = os.path.join(TMP, "acct")
    os.makedirs(d)
    auth.configure(d, d)
    made, errors = [], []

    def setup(name):
        try:
            made.append(auth.create_user(name, PW, "admin", first=True))
        except auth.AuthError as e:
            errors.append(str(e))
    ts = [threading.Thread(target=setup, args=(f"admin{i}",)) for i in range(4)]
    for t in ts:
        t.start()
    for t in ts:
        t.join()
    check("four first-admin setups at once make one admin", len(made) == 1 and len(errors) == 3, (made, errors))

    # The time a sign-in takes does not tell whether the name exists.
    def took(name):
        t0 = time.perf_counter()
        try:
            auth.sign_in(name, "wrong-password", who=f"203.0.113.{len(name)}")
        except Exception:
            pass
        return time.perf_counter() - t0
    from ametone import throttle
    known = min(took(made[0]["name"]) for _ in range(2))
    throttle.reset()
    unknown = min(took("nobody-here") for _ in range(2))
    throttle.reset()
    check(f"unknown name {unknown * 1000:.0f} ms, wrong password {known * 1000:.0f} ms (same work)", 0.5 < unknown / known < 2, (unknown, known))

    # New hashes at the current cost; an older, cheaper one is stored again at the next sign-in.
    check("new passwords hashed at scrypt 2^15", auth._load()["users"][0]["pw"].split("$")[1] == str(2 ** 15))
    import hashlib
    import secrets
    salt = secrets.token_bytes(16)
    old = f"scrypt$16384$8$1${salt.hex()}${hashlib.scrypt(PW.encode(), salt=salt, n=2 ** 14, r=8, p=1, dklen=32).hex()}"
    with auth._lock:
        auth._load()["users"][0]["pw"] = old
        auth._save()
    auth.sign_in(made[0]["name"], PW, who="192.0.2.1")
    check("an older hash still signs in and is upgraded", auth._load()["users"][0]["pw"].split("$")[1] == str(2 ** 15))

    code = auth.new_pair_code(made[0]["id"])["code"]
    auth.update_user(made[0]["id"], password=PW + "-new")
    try:
        auth.claim_pair_code(code, "192.0.2.2")
        gone = False
    except auth.AuthError:
        gone = True
    check("a password change ends a pairing code given out before", gone)


def access_log():
    import logging
    from ametone import app as _app  # noqa: F401  (adds the filter)
    rec = logging.LogRecord("uvicorn.access", logging.INFO, "", 0, '%s - "%s %s HTTP/%s" %d', ("1.2.3.4", "GET", "/library/5/audio?v=1&key=SECRET123", "1.1", 200), None)
    for f in logging.getLogger("uvicorn.access").filters:
        f.filter(rec)
    line = rec.getMessage()
    check("the access log hides media keys", "SECRET123" not in line and "key=***" in line, line)


def cover_names():
    from ametone import covers
    covers.init(os.path.join(TMP, "covers-cache"))
    h = covers.hash_for("t1", "v1", lambda: b"\xff\xd8\xff picture bytes")
    check("cover addresses are 32 hex digits of SHA-256", bool(h and re.fullmatch(r"[0-9a-f]{32}", h)) and covers.original(h) is not None, h)


def free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def server():
    lib, cache = os.environ["SAVE_DIRECTORY"], os.environ["CACHE_DIRECTORY"]
    port = free_port()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_SETUP_CODE": "TEST2345", "AMETONE_NO_DEFAULT_PLUGINS": "1"}
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port), "--no-server-header"],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    try:
        for _ in range(60):
            try:
                c.get("/config", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        h = c.get("/").headers
        check("the page runs only its own scripts and is never framed (CSP), nosniff on answers",
              "script-src 'self'" in h.get("content-security-policy", "") and "frame-ancestors 'none'" in h.get("content-security-policy", "")
              and h.get("x-content-type-options") == "nosniff", dict(h))
        check("no server name in the answers", "server" not in c.get("/config").headers, dict(c.get("/config").headers))
        r = c.post("/auth/setup", json={"name": "owner", "password": PW, "app": True, "code": "TEST2345"})
        bearer = {"authorization": f"Bearer {r.json().get('token', '')}"}
        st = {p: c.get(p, headers=bearer).status_code for p in ("/docs", "/redoc", "/openapi.json")}
        check("API pages are off unless asked for (AMETONE_API_DOCS=1)", all(v == 404 for v in st.values()), st)
        r = c.post("/auth/login", json={"name": "owner", "password": PW})
        body = r.json()
        check("browser sign-in: a cookie, and no token or media key in the answer",
              r.status_code == 200 and "ametone_session" in r.headers.get("set-cookie", "") and "token" not in body and "media_key" not in body, body)
        r = c.post("/auth/login", json={"name": "owner", "password": PW, "app": True})
        check("app sign-in: the token in the answer", bool(r.json().get("token")))

        c.post("/auth/users", json={"name": "listener1", "password": PW, "role": "listener"}, headers=bearer)
        lt = c.post("/auth/login", json={"name": "listener1", "password": PW, "app": True}).json().get("token", "")
        check("/config gives the library folder to an admin", bool(c.get("/config", headers=bearer).json().get("save_directory")))
        check("/config keeps the library folder from other accounts", c.get("/config", headers={"authorization": f"Bearer {lt}"}).json().get("save_directory") is None)
        from ametone import config as cfg
        msg = cfg.plain_paths(f"ffmpeg: {lib}/Artist/song.mp3 and {cache}/work/x.wav: no such file")
        check("error messages name folders by role", lib not in msg and cache not in msg and "<library>/Artist" in msg, msg)
        r = c.get("/search?url=https://example.org/x", headers={**bearer, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document"})
        check("a link to /search opened as a page starts nothing", r.status_code == 403, r.status_code)
        for i in range(3):
            c.post("/stats/listen", json={"track_id": f"made-up-{i}", "seconds": 30, "played": True}, headers=bearer)
        r = c.get("/stats?range=all", headers=bearer)
        check("listens for tracks the library lacks add no per-track keys", r.status_code == 200 and "made-up-" not in r.text, r.text[:200])

        # Two files with the same size and the same first and last 64 KB, different in the middle.
        a_path, b_path = os.path.join(TMP, "a.wav"), os.path.join(TMP, "b.wav")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=f=440:d=4", a_path], check=True)
        data = bytearray(open(a_path, "rb").read())
        data[len(data) // 2] ^= 0xFF
        open(b_path, "wb").write(bytes(data))
        from ametone import dupes
        check("the two test files share the quick print", dupes.fingerprint(a_path) == dupes.fingerprint(b_path))
        ida = c.post("/upload", files={"file": ("a.wav", open(a_path, "rb"), "audio/wav")}, headers=bearer).json().get("video_id")
        idb = c.post("/upload", files={"file": ("b.wav", open(b_path, "rb"), "audio/wav")}, headers=bearer).json().get("video_id")
        kept = open(os.path.join(cache, "work", f"{ida}.wav"), "rb").read() == open(a_path, "rb").read()
        check("an upload sharing another's print gets its own id and leaves that file alone", ida and idb and ida != idb and kept, (ida, idb, kept))
        ida2 = c.post("/upload", files={"file": ("a.wav", open(a_path, "rb"), "audio/wav")}, headers=bearer).json().get("video_id")
        check("the same file again is the same source", ida2 == ida, (ida, ida2))
        check("copies are confirmed byte for byte", not dupes.same_bytes(a_path, b_path) and dupes.same_bytes(a_path, a_path))

        r = c.post("/shares", json={"kind": "favorites", "ref": "", "duration": "7d"}, headers=bearer)
        tok = r.json().get("token", "")
        check("a new Shared list's address has 16 letters and digits", bool(re.fullmatch(r"[a-z0-9]{16}", tok)), tok)
        codes = [c.get(f"/share/nosuch{i:04d}x/api/info").status_code for i in range(32)]
        check("guessing link addresses: unknown ones wait after 30", codes[:30].count(404) == 30 and codes[-1] == 429, codes)
    finally:
        srv.terminate()
        srv.wait(10)


def discovery_links():
    """Look for New Files: a link to a file outside the library is not taken in; a real file is."""
    from ametone import store
    lib = os.environ["SAVE_DIRECTORY"]
    outside = os.path.join(TMP, "outside.wav")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=f=300:d=2", outside], check=True)
    os.symlink(outside, os.path.join(lib, "linked.wav"))
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=f=500:d=2", os.path.join(lib, "real.wav")], check=True)
    store.discover_unindexed()
    names = [it.get("rel_path") for it in store.db.get_library()]
    check("Look for New Files skips a link that points outside the library", "real.wav" in names and "linked.wav" not in names, names)


def small_ones():
    from ametone import plugins, store
    refused = []
    for spec in ("--index-url=https://example.org/simple", "-e git+https://example.org/x", "-r reqs.txt"):
        try:
            plugins.parse(spec)
        except ValueError:
            refused.append(spec)
    check("a plugin name never reaches pip as an option", len(refused) == 3, refused)
    check("a plain plugin name still works", plugins.parse("ametone-archive") == ("ametone-archive", "ametone-archive"))
    # A backslash in a search is a character, not LIKE's escape character (it used to swallow the next % or _).
    check("searching with a backslash does not fail", isinstance(store.db.suggest_tags("genre", "x\\"), list))


def main() -> int:
    cache_headers()
    throttle_marks()
    accounts()
    access_log()
    cover_names()
    server()
    discovery_links()
    small_ones()
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
