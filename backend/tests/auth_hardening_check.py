"""
Sign-in hardening (throttle.py, owner 2026-12-07): tries to get past the limits on guessing.

Starts its own server on a throwaway folder; your library and server are not touched. Requests come from this
machine, so the Cloudflare header `CF-Connecting-IP` is believed (as from a tunnel on this machine): each test
"visitor" is a made-up internet address.

Usage: python backend/tests/auth_hardening_check.py   (project venv; about 20 s)
"""
import os
import socket
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
results = []
PW = "correct horse battery"


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


def free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def unit_checks():
    """client_address / is_local / plugin installs, with made-up requests (no server)."""
    from ametone import throttle
    from ametone.routes.plugins import may_install

    def req(peer, **headers):
        return SimpleNamespace(client=SimpleNamespace(host=peer), headers={k.replace("_", "-"): v for k, v in headers.items()},
                               state=SimpleNamespace(user=None))
    check("tunnel on this machine: the visitor's address is used", throttle.client_address(req("127.0.0.1", cf_connecting_ip="203.0.113.5")) == "203.0.113.5")
    check("tunnel in the home network (docker): believed too", throttle.client_address(req("172.17.0.3", cf_connecting_ip="203.0.113.5")) == "203.0.113.5")
    check("straight from the internet: a made-up header is ignored", throttle.client_address(req("198.51.100.9", cf_connecting_ip="10.0.0.2")) == "198.51.100.9")
    check("another proxy on this machine: the address it saw is used", throttle.client_address(req("127.0.0.1", x_forwarded_for="203.0.113.7")) == "203.0.113.7")
    check("another proxy: only its own (last) entry counts, not what the visitor wrote", throttle.client_address(req("127.0.0.1", x_forwarded_for="10.0.0.1, 203.0.113.7")) == "203.0.113.7")
    check("nginx's X-Real-IP is used too", throttle.client_address(req("192.168.1.2", x_real_ip="203.0.113.8")) == "203.0.113.8")
    check("straight from the internet: a made-up X-Forwarded-For is ignored", throttle.client_address(req("198.51.100.9", x_forwarded_for="10.0.0.2")) == "198.51.100.9")
    check("a proxy's header that is not an address: the proxy's own counts", throttle.client_address(req("127.0.0.1", x_forwarded_for="unknown")) == "127.0.0.1")
    check("through the tunnel is never local", not throttle.is_local(req("127.0.0.1", cf_connecting_ip="203.0.113.5")))
    check("home network is local", throttle.is_local(req("192.168.1.20")))
    check("another proxy's header is never local", not throttle.is_local(req("127.0.0.1", x_forwarded_for="203.0.113.5")))
    check("plugins: this machine may install (sign-in off)", may_install(req("127.0.0.1")))
    check("plugins: through a tunnel on this machine may not", not may_install(req("127.0.0.1", cf_connecting_ip="203.0.113.5")))
    check("plugins: through another proxy may not", not may_install(req("127.0.0.1", x_forwarded_for="203.0.113.5")))


def main() -> int:
    unit_checks()
    tmp = tempfile.mkdtemp(prefix="ametone-authhard-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    port = free_port()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_SETUP_CODE": "TEST2345", "AMETONE_NO_DEFAULT_PLUGINS": "1"}
    env.pop("AMETONE_ALLOW_REMOTE_SETUP", None)
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    c = httpx.Client(base_url=base, timeout=30)
    try:
        for _ in range(60):
            try:
                c.get("/config", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        net = lambda ip: {"cf-connecting-ip": ip}  # noqa: E731

        # A fresh server shows only its setup (first_start_check.py); running without accounts is chosen with the code.
        check("fresh server: the library waits for setup", c.get("/library").status_code == 403)
        r = c.post("/auth/open", json={"code": "TEST2345"})
        check("run without accounts, with the setup code", r.status_code == 200, r.text)

        # Sign-in off: only home names and pages from home places or the app (no rebound names, no other sites).
        for host, ok in (("192.168.1.20:8000", True), ("localhost:8000", True), ("nas.local", True), ("music", True),
                         ("music.attacker.example", False)):
            st = c.get("/library", headers={"host": host}).status_code
            check(f"sign-in off, Host {host}: {'answered' if ok else 'refused'}", (st != 403) == ok, st)
        for origin, ok in (("http://localhost", True), ("http://192.168.1.20:8000", True), ("https://attacker.example", False)):
            st = c.get("/library", headers={"origin": origin}).status_code
            check(f"sign-in off, a page from {origin}: {'answered' if ok else 'refused'}", (st != 403) == ok, st)

        r = c.post("/auth/setup", json={"name": "owner", "password": PW}, headers=net("203.0.113.1"))
        check("first admin from the internet is refused", r.status_code == 403, r.status_code)
        r = c.post("/auth/setup", json={"name": "owner", "password": PW, "app": True})
        check("first admin without the setup code is refused", r.status_code == 403, r.status_code)
        r = c.post("/auth/setup", json={"name": "owner", "password": PW, "app": True, "code": "WRONG234"})
        check("first admin with a wrong setup code is refused", r.status_code == 403, r.status_code)
        r = c.post("/auth/setup", json={"name": "owner", "password": PW, "app": True, "code": "test-2345"})
        check("first admin from this machine with the code from the log", r.status_code == 200, r.text)
        admin = {"authorization": f"Bearer {r.json().get('token', '')}"}
        c.post("/auth/users", json={"name": "victim", "password": PW}, headers=admin)

        # 30 wrong passwords at once from one address: only the first 3 reach the password check.
        def wrong(i, ip="203.0.113.7", name="owner"):
            return c.post("/auth/login", json={"name": name, "password": f"guess{i}", "app": True}, headers=net(ip)).status_code
        with ThreadPoolExecutor(30) as pool:
            codes = list(pool.map(wrong, range(30)))
        check("parallel guessing: only 3 tries are checked", codes.count(401) == 3 and codes.count(429) == 27, sorted(codes))
        r = c.post("/auth/login", json={"name": "owner", "password": "guess", "app": True}, headers=net("203.0.113.7"))
        check("the guesser waits (429 with Retry-After)", r.status_code == 429 and int(r.headers.get("retry-after", 0)) >= 1, (r.status_code, r.headers.get("retry-after")))

        r = c.post("/auth/login", json={"name": "owner", "password": PW, "app": True}, headers=net("198.51.100.20"))
        check("the owner signs in from elsewhere meanwhile", r.status_code == 200, r.status_code)

        # One address trying many accounts: stopped after 20 wrong tries.
        codes = [wrong(i, "203.0.113.9", f"user{i}") for i in range(25)]
        check("one address, many accounts: stopped after 20", codes[:20].count(401) == 20 and set(codes[20:]) == {429}, codes)

        # Many addresses against one account: slowed to one try a minute after 50.
        codes = [wrong(i, f"198.18.{i // 200}.{i % 200 + 1}", "victim") for i in range(52)]
        check("many addresses, one account: slowed after 50", codes[:50].count(401) == 50 and 429 in codes[50:], codes[45:])

        # Pairing codes are counted the same way (per address).
        codes = [c.post("/auth/pair/claim", json={"code": f"WRONG{i:03d}"}, headers=net("203.0.113.30")).status_code for i in range(6)]
        check("wrong pairing codes: the address waits after 3", codes[:3] == [401] * 3 and 429 in codes[3:], codes)
    finally:
        srv.terminate()
        srv.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
