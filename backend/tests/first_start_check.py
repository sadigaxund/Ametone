"""
First start (owner, 2026-12-08): a fresh server shows only its setup until the admin account exists or running
without accounts is chosen (the setup code from the log, or AMETONE_AUTH=off on the server).

Starts its own servers on throwaway folders; your library and server are not touched.
Usage: python backend/tests/first_start_check.py
"""
import os
import socket
import subprocess
import sys
import tempfile
import time

import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = "TESTCODE"
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


def start(tmp: str, **extra):
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib, exist_ok=True)
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    env = {k: v for k, v in os.environ.items() if k not in ("AMETONE_AUTH", "AMETONE_LAUNCH_TOKEN")}
    env.update({"SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_NO_DEFAULT_PLUGINS": "1", "AMETONE_SETUP_CODE": CODE, **extra})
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


def stop(srv):
    srv.terminate(); srv.wait(10)


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-first-")

    # 1. A fresh server: only the setup.
    a = os.path.join(tmp, "a")
    srv, c = start(a)
    try:
        cfg = c.get("/config").json()
        check("a fresh server says setup is needed", cfg.get("auth", {}).get("setup") is True, cfg.get("auth"))
        check("its page loads", c.get("/").status_code in (200, 503))
        r = c.get("/library")
        check("the library is closed until setup", r.status_code == 403 and r.json().get("setup") is True, r.status_code)
        check("Import is closed until setup", c.get("/source-search", params={"q": "x"}).status_code == 403)
        check("no accounts needs the setup code", c.post("/auth/open", json={"code": "WRONG123"}).status_code == 403)
        r = c.post("/auth/open", json={"code": CODE})
        check("no accounts with the code", r.status_code == 200, r.text)
        check("then the library opens", c.get("/library").status_code == 200)
        check("and setup is no longer asked", not c.get("/config").json().get("auth", {}).get("setup"))
        check("a second choice is refused", c.post("/auth/open", json={"code": CODE}).status_code == 409)
    finally:
        stop(srv)
    srv, c = start(a)
    try:
        check("the choice lasts across a restart", c.get("/library").status_code == 200)
        r = c.post("/auth/setup", json={"name": "owner", "password": "a-long-password-1", "code": CODE})
        check("an admin can still be made later (Settings › Account)", r.status_code == 200, r.text)
        check("which turns sign-in on", httpx.get(str(c.base_url) + "/library").status_code == 401)
    finally:
        stop(srv)

    # 2. A fresh server where the admin is made at the first start.
    srv, c = start(os.path.join(tmp, "b"))
    try:
        check("the first admin needs the code", c.post("/auth/setup", json={"name": "owner", "password": "a-long-password-1", "code": "NOPE1234"}).status_code == 403)
        r = c.post("/auth/setup", json={"name": "owner", "password": "a-long-password-1", "code": CODE})
        check("the first admin with the code", r.status_code == 200, r.text)
        check("signed in: the library opens", c.get("/library").status_code == 200)
        check("someone else must sign in", httpx.get(str(c.base_url) + "/library").status_code == 401)
    finally:
        stop(srv)

    # 3. AMETONE_AUTH=off: no setup at all.
    srv, c = start(os.path.join(tmp, "c"), AMETONE_AUTH="off")
    try:
        check("AMETONE_AUTH=off: no setup", not c.get("/config").json().get("auth", {}).get("setup"))
        check("AMETONE_AUTH=off: the library opens", c.get("/library").status_code == 200)
    finally:
        stop(srv)

    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
