"""A library server behind a proxy that packs answers in zstd when asked (Cloudflare does): the desktop app's backend
still reads them, stores them readable, and never serves a packed stored answer.

Usage (own throwaway servers, Python 3.14 or newer): python backend/tests/remote_zstd_check.py"""
import hashlib
import os
import sys
import tempfile
import threading
import time
from compression import zstd
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import httpx

from remote_gate_check import check, port, results, serve


def packer(owner: str) -> ThreadingHTTPServer:
    """Passes requests to the owner and packs the answer in zstd whenever the request offers it."""
    up = httpx.Client(base_url=owner, timeout=20)

    class H(BaseHTTPRequestHandler):
        def do_GET(self):
            headers = {k: v for k, v in self.headers.items() if k.lower() not in ("host", "accept-encoding", "connection")}
            r = up.get(self.path, headers=headers)
            body = r.content
            self.send_response(r.status_code)
            self.send_header("Content-Type", r.headers.get("content-type", "application/octet-stream"))
            if "zstd" in self.headers.get("Accept-Encoding", ""):
                body = zstd.compress(body)
                self.send_header("Content-Encoding", "zstd")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass

    srv = ThreadingHTTPServer(("127.0.0.1", port()), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-zstd-")
    os.makedirs(os.path.join(tmp, "owner"))
    po, pr = port(), port()
    owner, oc = serve({"SAVE_DIRECTORY": os.path.join(tmp, "owner"), "CACHE_DIRECTORY": os.path.join(tmp, "oc")}, po)
    pack = packer(f"http://127.0.0.1:{po}")
    os.environ.pop("SAVE_DIRECTORY", None)
    relay, rc = serve({"CACHE_DIRECTORY": os.path.join(tmp, "rc"), "REMOTE_URLS": f"http://127.0.0.1:{pack.server_port}"}, pr)
    browser = {"Accept-Encoding": "gzip, deflate, br, zstd"}
    answers = os.path.join(tmp, "rc", "remote", "answers")
    try:
        for _ in range(20):
            if rc.get("/config").json().get("library", {}).get("mode") == "remote":
                break
            time.sleep(0.5)
        r = rc.get("/library", headers=browser)
        check("the library comes through", r.status_code == 200 and "items" in r.json(), (r.status_code, r.content[:120]))
        r = rc.get("/playlists", headers=browser)
        check("another list comes through readable", r.status_code == 200 and "items" in r.json(), (r.status_code, r.content[:120]))
        key = hashlib.sha1(b"/playlists?").hexdigest()
        with open(os.path.join(answers, key), "rb") as f:
            check("its stored copy is readable", f.read(1) == b"{")
        with open(os.path.join(answers, hashlib.sha1(b"/pins?").hexdigest()), "wb") as f:
            f.write(zstd.compress(b'{"items": []}'))  # stored packed by an older version
        with open(os.path.join(answers, hashlib.sha1(b"/pins?").hexdigest()) + ".type", "w") as f:
            f.write("application/json")
        pack.shutdown(); pack.server_close()
        rc.post("/remote/probe")
        r = rc.get("/pins", headers=browser)
        check("a packed stored answer is not served while away", r.status_code == 503, (r.status_code, r.content[:60]))
        r = rc.get("/playlists", headers=browser)
        check("a readable one is", r.status_code == 200 and r.headers.get("x-ametone-offline") == "1", r.status_code)
    finally:
        relay.terminate(); owner.terminate(); relay.wait(10); owner.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
