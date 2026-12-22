"""A library server that closes a kept connection just as the desktop app's backend uses it again: nothing is answered as
away, reads and changes arrive once, and the address in use stays.

Usage (own throwaway servers): python backend/tests/remote_keepalive_check.py"""
import os
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import httpx

from remote_gate_check import check, port, results, serve


def closer(owner: str):
    """Passes requests to the owner; the second request on a connection is dropped unanswered (an idle close that met
    it). Counts what reached the owner."""
    up = httpx.Client(base_url=owner, timeout=20)
    seen = {"dropped": 0, "passed": []}

    class H(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def setup(self):
            super().setup()
            self.n = 0

        def _any(self):
            self.n += 1
            if self.n == 2:
                seen["dropped"] += 1
                self.close_connection = True
                self.connection.shutdown(2)
                return
            size = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(size) if size else None
            headers = {k: v for k, v in self.headers.items() if k.lower() not in ("host", "connection", "content-length", "accept-encoding")}
            r = up.request(self.command, self.path, content=body, headers=headers)
            seen["passed"].append(f"{self.command} {self.path.split('?')[0]}")
            self.send_response(r.status_code)
            self.send_header("Content-Type", r.headers.get("content-type", "application/octet-stream"))
            self.send_header("Content-Length", str(len(r.content)))
            self.end_headers()
            self.wfile.write(r.content)

        do_GET = do_POST = do_PATCH = do_PUT = do_DELETE = _any

        def log_message(self, *a):
            pass

    srv = ThreadingHTTPServer(("127.0.0.1", port()), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, seen


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-keepalive-")
    os.makedirs(os.path.join(tmp, "owner"))
    po, pr = port(), port()
    owner, oc = serve({"SAVE_DIRECTORY": os.path.join(tmp, "owner"), "CACHE_DIRECTORY": os.path.join(tmp, "oc")}, po)
    front, seen = closer(f"http://127.0.0.1:{po}")
    os.environ.pop("SAVE_DIRECTORY", None)
    relay, rc = serve({"CACHE_DIRECTORY": os.path.join(tmp, "rc"), "REMOTE_URLS": f"http://127.0.0.1:{front.server_port}"}, pr)
    try:
        for _ in range(20):
            if rc.get("/config").json().get("library", {}).get("mode") == "remote" and rc.get("/library").status_code == 200:
                break
            time.sleep(0.5)
        seen["passed"].clear()
        away, reads = [], []
        for i in range(8):
            r = rc.put("/pins", json={"items": [{"field": "artist", "value": f"Artist {i}"}]})
            if r.status_code != 200 or r.headers.get("x-ametone-offline"):
                away.append((i, r.status_code))
            g = rc.get("/playlists")
            if g.status_code != 200 or g.headers.get("x-ametone-offline"):
                reads.append((i, g.status_code))
        check("connections were dropped as the server closed them", seen["dropped"] >= 4, seen["dropped"])
        check("no change was answered as away", not away, away)
        check("no read was answered from memory", not reads, reads)
        check("each change reached the server once", seen["passed"].count("PUT /pins") == 8, seen["passed"])
        made = rc.post("/playlists", json={"name": "Once"}).json()
        names = [p["name"] for p in oc.get("/playlists").json()["items"]]
        check("a new playlist after a dropped connection is made once", names.count("Once") == 1 and made.get("id"), names)
        check("the library server is still the one in use", rc.get("/config").json()["library"].get("online") is not False)
    finally:
        relay.terminate(); owner.terminate(); relay.wait(10); owner.wait(10)
        front.shutdown()
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
