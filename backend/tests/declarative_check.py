"""
Setting a server up from files (docs/plan.md, declarative setup): AMETONE_ADMIN_USER with AMETONE_ADMIN_PASSWORD_FILE
(or AMETONE_ADMIN_PASSWORD) makes the admin at the first start (no setup card), and never changes an existing account; AMETONE_REMOTE_HEADERS_FILE
adds extra headers per library-server address, winning over stored ones. Runs its own servers on throwaway folders.

Usage: python backend/tests/declarative_check.py   (project venv or /usr/bin/python3 with the deps; about 20 s)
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
sys.path.insert(0, ROOT)
TMP = tempfile.mkdtemp(prefix="ametone-declare-")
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


def start(env_extra: dict):
    lib, cache = os.path.join(TMP, "music"), os.path.join(TMP, "cache")
    os.makedirs(lib, exist_ok=True)
    port = free_port()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_NO_DEFAULT_PLUGINS": "1", **env_extra}
    env.pop("AMETONE_AUTH", None)
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    for _ in range(60):
        try:
            c.get("/config", timeout=1)
            break
        except httpx.HTTPError:
            time.sleep(0.5)
    return srv, c


def admin_from_files():
    pw1, pw2 = os.path.join(TMP, "pw1"), os.path.join(TMP, "pw2")
    open(pw1, "w").write("first-password-123\n")
    open(pw2, "w").write("second-password-456\n")
    srv, c = start({"AMETONE_ADMIN_USER": "boss", "AMETONE_ADMIN_PASSWORD_FILE": pw1})
    try:
        a = c.get("/config").json().get("auth", {})
        check("first start: sign-in is on, no setup card", a.get("enabled") and not a.get("setup"), a)
        r = c.post("/auth/login", json={"name": "boss", "password": "first-password-123", "app": True})
        check("the admin from the file signs in, as admin", r.status_code == 200 and r.json()["user"]["role"] == "admin", r.text)
    finally:
        srv.terminate()
        srv.wait(10)
    srv, c = start({"AMETONE_ADMIN_USER": "boss", "AMETONE_ADMIN_PASSWORD_FILE": pw2})
    try:
        old = c.post("/auth/login", json={"name": "boss", "password": "first-password-123", "app": True}).status_code
        new = c.post("/auth/login", json={"name": "boss", "password": "second-password-456", "app": True}).status_code
        check("a later start never changes the existing account", old == 200 and new == 401, (old, new))
    finally:
        srv.terminate()
        srv.wait(10)


def admin_from_plain_env():
    global TMP
    keep, TMP = TMP, tempfile.mkdtemp(prefix="ametone-declare-plain-")
    srv, c = start({"AMETONE_ADMIN_USER": "lazy", "AMETONE_ADMIN_PASSWORD": "plain-password-789"})
    try:
        a = c.get("/config").json().get("auth", {})
        check("plain password: sign-in is on, no setup card", a.get("enabled") and not a.get("setup"), a)
        r = c.post("/auth/login", json={"name": "lazy", "password": "plain-password-789", "app": True})
        check("the admin from AMETONE_ADMIN_PASSWORD signs in, as admin", r.status_code == 200 and r.json()["user"]["role"] == "admin", r.text)
    finally:
        srv.terminate()
        srv.wait(10)
        TMP = keep


def declared_headers():
    f = os.path.join(TMP, "headers.json")
    json.dump({"https://music.example/": {"CF-Access-Client-Id": "abc.access", "Authorization": "never", "bad name": "x"}}, open(f, "w"))
    os.environ["AMETONE_REMOTE_HEADERS_FILE"] = f
    os.environ.setdefault("CACHE_DIRECTORY", os.path.join(TMP, "cache-unit"))
    from ametone import remote
    h = remote._access("https://music.example")
    check("a declared header is sent to its address", h.get("CF-Access-Client-Id") == "abc.access", h)
    check("Authorization and malformed names are never taken from the file", "Authorization" not in h and "bad name" not in h, h)
    check("other addresses get none of them", "CF-Access-Client-Id" not in remote._access("https://other.example"))


def main() -> int:
    admin_from_files()
    admin_from_plain_env()
    declared_headers()
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
