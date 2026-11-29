"""Remote-library guard (docs/desktop-and-storage.md, step 1).

Usage: python tests/remote_check.py [owner_url]   (default http://127.0.0.1:8000)

Needs a running owner (a backend with --save-dir) holding at least two tracks. The script starts two relays to the
owner, a "home" one and a "public" one that refuses requests without the Access token (like Cloudflare Access), and
a remote backend (no save dir, temporary cache) pointed at both. Then it browses, plays and edits through the
remote backend, cuts the home relay, brings it back, cuts both, and checks each step. Takes about 90 s.
"""
import asyncio
import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
from urllib.parse import urlparse

import httpx

OWNER = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000").rstrip("/")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN = ("check-id", "check-secret")


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Relay:
    """A TCP relay to the owner that can be cut and restored. `token`: refuse connections without the headers."""

    def __init__(self, port: int, target: int, token: bool):
        self.port, self.target, self.token = port, target, token
        self.seen: list[str] = []
        self.loop = asyncio.new_event_loop()
        threading.Thread(target=self.loop.run_forever, daemon=True).start()
        self.server = None
        self.conns: set = set()

    async def _pipe(self, r, w):
        try:
            while d := await r.read(65536):
                w.write(d)
                await w.drain()
        except Exception:
            pass
        finally:
            w.close()

    async def _handle(self, cr, cw):
        self.conns.add(cw)
        try:
            head = await cr.readuntil(b"\r\n\r\n")
        except Exception:
            cw.close()
            return
        if self.token:
            low = head.lower()
            ok = (f"cf-access-client-id: {TOKEN[0]}\r\n".encode() in low
                  and f"cf-access-client-secret: {TOKEN[1]}\r\n".encode() in low)
            self.seen.append(("ok " if ok else "denied ") + head.split(b"\r\n")[0].decode())
            if not ok:
                cw.write(b"HTTP/1.1 403 Forbidden\r\ncontent-length: 0\r\nconnection: close\r\n\r\n")
                cw.close()
                return
        sr, sw = await asyncio.open_connection("127.0.0.1", self.target)
        self.conns.add(sw)
        sw.write(head)
        await asyncio.gather(self._pipe(cr, sw), self._pipe(sr, cw))

    def up(self):
        async def start():
            self.server = await asyncio.start_server(self._handle, "127.0.0.1", self.port)
        asyncio.run_coroutine_threadsafe(start(), self.loop).result()

    def down(self):
        async def stop():
            self.server.close()
            for w in list(self.conns):
                w.close()
            self.conns.clear()
        asyncio.run_coroutine_threadsafe(stop(), self.loop).result()


results: list[bool] = []


def check(name: str, ok: bool, info: str = "") -> None:
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{info}]" if info and not ok else ""))


def main() -> int:
    owner_port = urlparse(OWNER).port or 80
    home, public = Relay(free_port(), owner_port, False), Relay(free_port(), owner_port, True)
    home.up()
    public.up()
    port, cache = free_port(), tempfile.mkdtemp(prefix="youtify-remote-")
    R = f"http://127.0.0.1:{port}"
    env = {**os.environ, "CACHE_DIRECTORY": cache,
           "REMOTE_URLS": f"http://127.0.0.1:{home.port},http://127.0.0.1:{public.port}",
           "REMOTE_ACCESS_ID": TOKEN[0], "REMOTE_ACCESS_SECRET": TOKEN[1]}
    env.pop("SAVE_DIRECTORY", None)
    proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--port", str(port), "--host", "127.0.0.1"],
                            cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                httpx.get(R + "/config", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        run(R, cache, home, public)
    finally:
        proc.terminate()
        proc.wait(10)
    print(f"{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


def run(R: str, cache: str, home: Relay, public: Relay) -> None:
    g = lambda base, path, **k: httpx.get(base + path, timeout=30, **k)
    lib = lambda: g(R, "/config").json()["library"]

    # 1. browse and play through the home address
    lo, lr = g(OWNER, "/library").json(), g(R, "/library").json()
    check("library list equals the owner's", lo == lr and len(lr["items"]) >= 2, f"{len(lr.get('items', []))}")
    for path in ("/playlists", "/facets?field=artist", "/suggestions"):
        a, b = g(OWNER, path), g(R, path)
        check(f"{path} equals the owner's", a.status_code == b.status_code and a.content == b.content)
    items = lr["items"]
    t = items[0]
    a, b = g(OWNER, f"/library/{t['id']}/cover"), g(R, f"/library/{t['id']}/cover")
    check("cover passes through", a.status_code == b.status_code and a.content == b.content)
    rng = {"Range": "bytes=1000-50999"}
    a, b = g(OWNER, f"/library/{t['id']}/audio", headers=rng), g(R, f"/library/{t['id']}/audio", headers=rng)
    check("audio range request passes through (206, same bytes)", b.status_code == 206 and a.content == b.content)
    check("on the home address", lib()["server"].endswith(f":{home.port}"), json.dumps(lib()))

    # 2. changes go to the owner
    fav = bool(t.get("favorite"))
    r = httpx.patch(f"{R}/library/{t['id']}/favorite", json={"favorite": not fav}, timeout=30)
    now = next(x for x in g(OWNER, "/library").json()["items"] if x["id"] == t["id"])
    check("a change reaches the owner", r.status_code == 200 and bool(now["favorite"]) == (not fav), f"{r.status_code}")
    httpx.patch(f"{R}/library/{t['id']}/favorite", json={"favorite": fav}, timeout=30)

    # 3. offline copy: a local budget that fits only the first planned track
    plan = g(OWNER, "/cache-plan").json()["tracks"]
    first = plan[0]
    r = httpx.patch(f"{R}/settings", json={"hot_cache_gb": (first["size"] + 1000) / 1024 ** 3}, timeout=30)
    check("local offline budget set", r.status_code == 200, r.text[:200])
    st = httpx.post(f"{R}/cache/refresh", timeout=300).json()
    idx = json.load(open(os.path.join(cache, "remote", "offline", "index.json")))
    check("offline copy holds exactly the first planned track", st["tracks"] == 1 and list(idx) == [str(first["id"])],
          json.dumps(st))
    full = g(OWNER, first["url"]).content
    with open(os.path.join(cache, "remote", "offline", idx[str(first["id"])]["file"]), "rb") as f:
        check("offline copy is byte-identical", f.read() == full)

    # 4. away from home: the home address stops answering, the public one needs the token
    home.down()
    public.seen.clear()
    check("library still loads with home gone", g(R, "/library").json() == lo)
    c = lib()
    check("moved to the public address", c["server"].endswith(f":{public.port}") and c["online"], json.dumps(c))
    check("public address got the token on every request", public.seen and all(s.startswith("ok ") for s in public.seen),
          "; ".join(public.seen[:4]))
    secret = next(s for s in g(R, "/settings").json()["settings"] if s["key"] == "remote_access_secret")
    check("the secret never reaches the UI", secret["value"] is True and TOKEN[1] not in g(R, "/settings").text)

    # 5. home answers again: back within one probe interval, with no request needed
    home.up()
    t0 = time.time()
    while time.time() - t0 < 75 and not lib()["server"].endswith(f":{home.port}"):
        time.sleep(2)
    check(f"back home by itself ({time.time() - t0:.0f} s)", lib()["server"].endswith(f":{home.port}"))

    # 6. network cut
    home.down()
    public.down()
    r = g(R, "/library")
    check("library list served offline, marked", r.status_code == 200 and r.json() == lo
          and r.headers.get("x-youtify-offline") == "1", f"{r.status_code}")
    check("config says offline", lib()["online"] is False, json.dumps(lib()))
    r = g(R, first["url"])
    check("offline-copied track plays", r.status_code == 200 and r.content == full, f"{r.status_code}")
    r = g(R, f"/library/{first['id']}/audio", headers={"Range": "bytes=0-9999"})
    check("offline copy is seekable (206)", r.status_code == 206 and r.content == full[:10000], f"{r.status_code}")
    other = next(x for x in items if x["id"] != first["id"])
    r = g(R, f"/library/{other['id']}/audio")
    check("a track without an offline copy answers 503", r.status_code == 503, f"{r.status_code}")
    r = httpx.patch(f"{R}/library/{t['id']}/favorite", json={"favorite": fav}, timeout=30)
    check("changes are refused offline (503)", r.status_code == 503, f"{r.status_code}")

    # 7. network back
    home.up()
    public.up()
    r = g(R, "/library")
    check("online again on the next request", r.status_code == 200 and "x-youtify-offline" not in r.headers
          and lib()["online"], f"{r.status_code}")


if __name__ == "__main__":
    sys.exit(main())
