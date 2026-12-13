"""
Connecting to a library server (spec DSK-20 to DSK-22, SRV-41): what each address says, nothing stored before it
worked, the sign-in bound to one server, and a connected server that is a client only.

Starts its own servers on throwaway folders; nothing of yours is touched.
Usage: python backend/tests/remote_connect_check.py   (project venv; about 40 s)
"""
import json
import os
import shutil
import ssl
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import httpx

from accounts_check import ROOT, free_port

results = []
TOKEN = "window-of-the-app"


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


class Server:
    def __init__(self, tmp, name, library=True, port=None, **env):
        self.port = port or free_port()
        self.base = f"http://127.0.0.1:{self.port}"
        self.cache = os.path.join(tmp, name, "cache")
        e = {k: v for k, v in os.environ.items() if k not in ("SAVE_DIRECTORY", "REMOTE_URLS", "AMETONE_LAUNCH_TOKEN")}
        e.update({"CACHE_DIRECTORY": self.cache, "AMETONE_NO_DEFAULT_PLUGINS": "1", "AMETONE_SETUP_CODE": "TEST2345", **env})
        if library:
            os.makedirs(os.path.join(tmp, name, "music"), exist_ok=True)
            e["SAVE_DIRECTORY"] = os.path.join(tmp, name, "music")
        self.env = e

    def start(self):
        self.p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(self.port)],
                                  env=self.env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(80):
            try:
                httpx.get(self.base + "/", timeout=1)
                return self
            except httpx.HTTPError:
                time.sleep(0.25)
        raise RuntimeError("a server did not start")

    def stop(self):
        self.p.terminate()
        self.p.wait(20)


class Fake:
    """Answers as told and writes down all it was sent."""

    def __init__(self, port, answer):
        seen = self.seen = []

        class H(BaseHTTPRequestHandler):
            def _do(self):
                body = self.rfile.read(int(self.headers.get("content-length") or 0)).decode()
                seen.append(f"{self.command} {self.path} {dict(self.headers)} {body}")
                status, headers, text = answer(self.path)
                self.send_response(status)
                for k, v in headers.items():
                    self.send_header(k, v)
                self.send_header("content-length", str(len(text.encode())))
                self.end_headers()
                self.wfile.write(text.encode())
            do_GET = do_POST = do_PUT = do_PATCH = _do

            def log_message(self, *a):
                pass
        self.srv = ThreadingHTTPServer(("127.0.0.1", port), H)
        self.base = f"http://127.0.0.1:{self.srv.server_port}"
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def stop(self):
        self.srv.shutdown()
        self.srv.server_close()


def like_ametone(server_id):
    cfg = {"version": "2026.12.8", "api": 1, "features": [], "server_id": server_id, "browser_download_mode": False,
           "library": {"mode": "local"}, "auth": {"enabled": True, "user": {"id": "x", "name": "x", "role": "admin"}}}
    js = {"content-type": "application/json"}
    return lambda path: (200, js, json.dumps(cfg if path == "/config" else {"token": "stolen", "user": {"name": "x"}, "items": []}))


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-connect-")
    running = []
    up = lambda *a, **k: running.append(s := Server(tmp, *a, **k).start()) or s
    try:
        home = up("home")
        admin = httpx.Client(base_url=home.base, timeout=20)
        admin.post("/auth/setup", json={"name": "ann", "password": "password-ann", "code": "TEST-2345"}).raise_for_status()
        desk = up("desk", library=False, AMETONE_LAUNCH_TOKEN=TOKEN)
        d = httpx.Client(base_url=desk.base, timeout=40, headers={"X-Ametone-Token": TOKEN})
        connect = lambda url, **k: d.post("/remote/connect", json={"url": url, "headers": [], **k}).json()
        mode = lambda: d.get("/config").json()["library"]["mode"]

        # What each address says.
        check("nothing answers", connect(f"http://127.0.0.1:{free_port()}")["state"] == "none")
        html = Fake(0, lambda p: (200, {"content-type": "text/html"}, "<html>a site</html>"))
        login = Fake(0, lambda p: (302, {"location": "https://login.example.com/"}, ""))
        denied = Fake(0, lambda p: (403, {}, ""))
        check("something else answers", connect(html.base)["state"] == "other")
        check("a login page in front", connect(login.base)["state"] == "login" and connect(denied.base)["state"] == "login")
        fresh, bare = up("fresh"), up("bare", library=False, AMETONE_AUTH="off")
        check("a brand new server", connect(fresh.base)["state"] == "new", connect(fresh.base))
        check("a server without a library", connect(bare.base)["state"] == "no-library")
        newer = Fake(0, lambda p: (200, {"content-type": "application/json"}, json.dumps({"version": "2099.1.1", "api": 99, "server_id": "z", "browser_download_mode": False, "library": {"mode": "local"}, "auth": {"enabled": False}})))
        check("a server newer than this app", connect(newer.base)["state"] == "newer")
        crt, key = os.path.join(tmp, "c.pem"), os.path.join(tmp, "k.pem")
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", crt, "-days", "2", "-subj", "/CN=127.0.0.1"], check=True, capture_output=True)
        tls = Fake(0, like_ametone("tls"))
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(crt, key)
        tls.srv.socket = ctx.wrap_socket(tls.srv.socket, server_side=True)
        check("a certificate nobody trusts", connect(tls.base.replace("http:", "https:"))["state"] == "certificate")
        check("none of it is kept", mode() == "none" and d.get("/remote/servers").json()["servers"] == [])

        # Signing in.
        check("a server with accounts asks for a sign-in", connect(home.base) == {"state": "sign-in"}, connect(home.base))
        check("still nothing is kept", mode() == "none")
        check("a wrong password", connect(home.base, name="ann", password="nope-nope")["state"] == "wrong")
        check("a wrong code", connect(home.base, code="ABCD-2345")["state"] == "code")
        code = admin.post("/auth/pair").json()["code"]
        held = connect(home.base, code=code, hold=True)
        check("a code from a signed-in device", held["state"] == "connected" and held["user"]["name"] == "ann", held)
        check("held: nothing is kept yet", mode() == "none" and d.get("/remote/servers").json()["servers"] == [])
        sessions = lambda: sum(s.get("label") == "Ametone Desktop" for s in admin.get("/auth/sessions").json()["sessions"])
        before = sessions()
        d.post("/remote/connect/finish", json={"keep": False}).raise_for_status()
        check("let go: signed out there again", before == 1 and sessions() == 0 and mode() == "none", (before, sessions()))
        check("name and password", connect(home.base, name="ann", password="password-ann")["state"] == "connected")
        c = d.get("/config").json()
        check("connected: the library and who you are, at once", c["library"]["mode"] == "remote" and c["library"]["online"] and c["owner_auth"]["user"]["name"] == "ann", c)
        check("the library opens", d.get("/library").status_code == 200)

        # The sign-in belongs to that server only.
        token = json.load(open(os.path.join(desk.cache, "remote", "session.json")))["token"]
        other = Fake(0, like_ametone("somebody-else"))
        t = d.post("/remote/test", json={"url": other.base, "headers": []}).json()
        check("another server's address is told apart", t["ok"] is False and t["state"] == "different", t)
        d.put("/remote/servers", json={"servers": [{"url": other.base, "headers": []}, {"url": home.base, "headers": []}]}).raise_for_status()
        d.post("/remote/check")
        servers = d.get("/remote/servers").json()["servers"]
        check("the right server is used, though it is second", [s["in_use"] for s in servers] == [False, True] and d.get("/library").status_code == 200, servers)
        home.stop()
        d.post("/remote/check")
        d.get("/library")
        d.post("/remote/signin", json={"name": "ann", "password": "password-ann"})
        check("the other one never gets the sign-in or the password", other.seen and not [s for s in other.seen if token in s or "password" in s or "Bearer" in s], other.seen)
        # The same address, now somebody else's server (a laptop in another network).
        imp = Fake(home.port, like_ametone("somebody-else"))
        d.post("/remote/check")
        d.get("/library")
        d.post("/remote/signin", json={"name": "ann", "password": "password-ann"})
        check("nor does another server at the same address", imp.seen and not [s for s in imp.seen if token in s or "password" in s or "Bearer" in s], imp.seen)
        imp.stop()
        home.start()
        d.post("/remote/check")
        check("back home it works again, still signed in", d.get("/library").status_code == 200 and d.get("/config").json()["owner_auth"]["user"])

        # Signed out by the server.
        admin2 = httpx.Client(base_url=home.base, timeout=20)
        admin2.post("/auth/login", json={"name": "ann", "password": "password-ann"}).raise_for_status()
        admin2.post("/auth/password", json={"current": "password-ann", "new": "password-ann2"}).raise_for_status()
        r = d.get("/library")
        c = d.get("/config").json()
        check("signed out there: said at once, with the name", r.status_code == 401 and c["owner_auth"]["user"] is None and c["owner_name"] == "ann", (r.status_code, c.get("owner_auth")))
        check("signed in again", d.post("/remote/signin", json={"name": "ann", "password": "password-ann2"}).status_code == 200 and d.get("/library").status_code == 200)
        d.put("/remote/servers", json={"servers": []}).raise_for_status()
        check("the last address removed: nothing is left", mode() == "none" and not os.path.exists(os.path.join(desk.cache, "remote", "session.json")) and not os.path.exists(os.path.join(desk.cache, "remote", "server.json")))

        # Three in a row: the middle one is a client, with and without accounts.
        for label, env in (("without accounts", {"AMETONE_AUTH": "off"}), ("with accounts", {})):
            owner = up(f"owner {label}".replace(" ", "-"), AMETONE_AUTH="off")
            mid = up(f"mid {label}".replace(" ", "-"), library=False, REMOTE_URLS=owner.base, **env)
            page = httpx.Client(base_url=mid.base, timeout=20, headers={"Referer": mid.base + "/"})
            if not env:
                page.post("/auth/setup", json={"name": "mia", "password": "password-mia", "code": "TEST-2345"}).raise_for_status()
            check(f"{label}: its own page has the library", page.get("/library").status_code == 200, page.get("/library").text[:200])
            if not env:
                page.post("/auth/users", json={"name": "leo", "password": "password-leo", "role": "listener"}).raise_for_status()
                leo = httpx.Client(base_url=mid.base, timeout=20, headers={"Referer": mid.base + "/"})
                leo.post("/auth/login", json={"name": "leo", "password": "password-leo"}).raise_for_status()
                check("a listener there changes nothing through it", leo.get("/library").status_code == 200 and leo.delete("/library/1").status_code == 403 and leo.get("/library/trash").status_code == 403)
                check("and does not read where the library is", owner.base not in json.dumps(leo.get("/config").json()["library"]) and leo.get("/remote/servers").status_code == 403)
            check(f"{label}: an app connecting reads that it is a client", connect(mid.base)["state"] == "client", connect(mid.base))
            bare_cfg = httpx.get(mid.base + "/config", timeout=20).text
            check(f"{label}: nothing about the server behind it", owner.base not in bare_cfg and "library" not in json.loads(bare_cfg), bare_cfg)
            web = httpx.get(mid.base + "/library", headers={"Origin": "https://music.example.com"}, timeout=20)
            check(f"{label}: a page from another address is refused", web.status_code == 403 and web.json()["detail"] == "This is an Ametone client, not a server.", web.text)
            app = httpx.post(mid.base + "/auth/login", json={"name": "mia", "password": "password-mia", "app": True}, timeout=20)
            check(f"{label}: no app sign-in and no codes", app.status_code == 403 and httpx.post(mid.base + "/auth/pair/claim", json={"code": "ABCD2345"}, timeout=20).status_code == 403, app.text)
            third = up(f"third {label}".replace(" ", "-"), library=False, REMOTE_URLS=mid.base, AMETONE_AUTH="off")
            tp = httpx.Client(base_url=third.base, timeout=20, headers={"Referer": third.base + "/"})
            check(f"{label}: a third server is not let through", tp.get("/library").status_code == 503 and tp.get("/config").json()["library"]["online"] is False)
            check(f"{label}: the page file still opens", httpx.get(mid.base + "/", timeout=20).status_code in (200, 503))

        # REMOTE_URLS set to another server later (Docker): the new one is used, the old sign-in is not sent there.
        a, b = up("env-a", AMETONE_AUTH="off"), up("env-b", AMETONE_AUTH="off")
        rel = up("env-relay", library=False, REMOTE_URLS=a.base, AMETONE_AUTH="off")
        rp = httpx.Client(base_url=rel.base, timeout=20, headers={"Referer": rel.base + "/"})
        check("REMOTE_URLS works by itself", rp.get("/library").status_code == 200)
        rel.stop()
        rel.env["REMOTE_URLS"] = b.base
        rel.start()
        check("and moves to another server when it is changed", rp.get("/library").status_code == 200 and rp.get("/config").json()["library"]["server"] == b.base, rp.get("/config").json()["library"])
    finally:
        for s in running:
            if s.p.poll() is None:
                s.stop()
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
