"""Signed-In Devices keeps one entry per device (SET-38, owner 2026-12-12). Starts its own server on a throwaway folder.

    python backend/tests/devices_check.py        (project venv)
"""
import json, os, shutil, socket, subprocess, sys, tempfile, time
import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tmp = tempfile.mkdtemp(prefix="ametone-dev-")
os.makedirs(tmp + "/music")
s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
env = {**os.environ, "SAVE_DIRECTORY": tmp + "/music", "CACHE_DIRECTORY": tmp + "/cache", "AMETONE_SETUP_CODE": "TEST2345", "AMETONE_NO_DEFAULT_PLUGINS": "1", "LIBRARY_WRITE_DELAY": "0"}
p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--port", str(port)], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = f"http://127.0.0.1:{port}"
failed = 0


def check(ok, what, detail=""):
    global failed
    failed += not ok
    print(("ok   " if ok else "FAIL ") + what + ("" if ok else f"  ({detail})"))


def post(path, body, token=None):
    return httpx.post(base + path, json=body, headers={"authorization": f"Bearer {token}"} if token else {}, timeout=30)


def login(device=None, name="first", pw="first-pass-1"):
    return post("/auth/login", {"name": name, "password": pw, "app": True, "label": "Phone", **({"device": device} if device else {})}).json()["token"]


def entries(token):
    r = httpx.get(base + "/auth/sessions", headers={"authorization": f"Bearer {token}"}, timeout=30)
    return len(r.json()["sessions"]) if r.status_code == 200 else r.status_code


PHONE, TABLET = "android-" + "a1" * 16, "android-" + "b2" * 16
try:
    for _ in range(80):
        try:
            httpx.get(base + "/config", timeout=1); break
        except httpx.HTTPError:
            time.sleep(0.3)
    first = post("/auth/setup", {"name": "first", "password": "first-pass-1", "app": True, "code": "TEST-2345", "device": PHONE}).json()["token"]
    check(entries(first) == 1, "the first sign-in is one entry")
    again = login(PHONE)
    check(entries(again) == 1, "the same device signing in again keeps one entry", entries(again))
    check(entries(first) == 401, "and its older session is over", entries(first))
    tablet = login(TABLET)
    check(entries(again) == 2, "another device has its own")
    old = login(); older = login()
    check(entries(again) == 4, "clients without an id are listed as before")
    check(post("/auth/device", {"device": TABLET}, old).status_code == 200 and entries(old) == 3 and entries(tablet) == 401, "a session that says its device takes over that device's entry", entries(old))
    check(post("/auth/device", {"device": "x"}, older).status_code == 200 and entries(older) == 3, "something that is no id changes nothing")
    post("/auth/users", {"name": "second", "password": "second-pass", "role": "listener"}, again)
    other = login(PHONE, "second", "second-pass")
    check(entries(other) == 1 and entries(again) == 3, "another account on the same device ends nobody's session", (entries(other), entries(again)))
    code = post("/auth/pair", {}, again).json()["code"]
    paired = post("/auth/pair/claim", {"code": code, "label": "Phone", "device": PHONE}).json()["token"]
    check(entries(paired) == 3 and entries(again) == 401, "a code signs in the same way", entries(paired))
    check(post("/auth/device", {"device": PHONE}).status_code == 401, "an id alone gets nobody in")
    r = post("/auth/password", {"current": "first-pass-1", "new": "first-pass-2", "app": True, "label": "Phone", "device": PHONE}, paired).json()
    got = httpx.get(base + "/auth/sessions", headers={"authorization": f"Bearer {r['token']}"}, timeout=30).json()["sessions"]
    check([x["label"] for x in got] == ["Phone"], "a changed password leaves one entry, with its name", got)
    check("device" not in got[0] and PHONE not in open(tmp + "/music/.ametone/auth.json").read(), "the id is neither shown nor kept as it is")
finally:
    p.terminate(); p.wait(20)
    shutil.rmtree(tmp, ignore_errors=True)
print("all ok" if not failed else f"{failed} failed")
sys.exit(bool(failed))
