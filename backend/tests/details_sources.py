"""A stand-in for the three sources of Search Details, for the checks (no internet). Every title it is asked for is known,
but "Unknown..." (nothing), "Longer..." (30 s longer than asked) and "Other..." (by another artist).
Usage: python backend/tests/details_sources.py <port>; the server under test gets `env(port)`."""
import io
import json
import re
import sys
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

LENGTH = {"s": 180}   # how long the found songs are
FAIL: set = set()     # sources that answer 500 ("mb", "caa", "wd")
BUSY = {"n": 0}       # this many answers of "mb" are "busy" first
ASKED: list = []
_songs: dict = {}


def env(port: int) -> dict:
    base = f"http://127.0.0.1:{port}"
    return {"AMETONE_DETAILS_MB": base + "/mb/", "AMETONE_DETAILS_CAA": base + "/caa/", "AMETONE_DETAILS_WD": base + "/wd", "AMETONE_DETAILS_SPEED": "0.02"}


def _id(s: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, s))


def _picture() -> bytes:
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (900, 900), "#123456")
    ImageDraw.Draw(img).ellipse((100, 100, 600, 600), fill="#ffaa33")
    buf = io.BytesIO()
    img.save(buf, "JPEG")
    return buf.getvalue()


def _recording(title: str, artist: str, album: str, extra: int = 0) -> dict:
    rid = _id(title + album)
    group = {"id": _id("g" + album), "primary-type": "Album"}
    _songs[rid] = {"id": rid, "title": title, "score": 100, "length": (LENGTH["s"] + extra) * 1000, "first-release-date": "2001-05-01",
                   "artist-credit": [{"name": artist, "artist": {"name": artist, "genres": []}}], "genres": [{"name": "electronic", "count": 5}, {"name": "house", "count": 3}],
                   "releases": [{"id": _id("r" + album), "title": album, "status": "Official", "date": "2001", "release-group": group}],
                   "relations": [{"type": "performance", "work": {"id": _id("w" + title), "attributes": [{"type": "Key", "value": "D major"}],
                                                                  "relations": [{"type": "composer", "artist": {"name": "Ada Composer"}}]}}]}
    return _songs[rid]


def _search(q: str) -> list:
    title = (re.search(r'recording:"([^"]+)"', q) or [None, q])[1].strip()
    artist = (re.search(r'artist:"([^"]+)"', q) or [None, "Found Artist"])[1]
    if title.startswith("Unknown"):
        return []
    if title.startswith("Other"):
        artist = "Somebody Else"
    more = 30 if title.startswith("Longer") else 0
    return [_recording(title, artist, "Found Album", more), _recording(title, artist, "Second Album", more)]


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, status: int, body, kind: str = "application/json"):
        raw = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        u = urlsplit(self.path)
        src, _, path = u.path.lstrip("/").partition("/")
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        ASKED.append((src, path, q, self.headers.get("User-Agent")))
        if src in FAIL:
            return self._send(500, {})
        if src == "mb":
            if BUSY["n"] > 0:
                BUSY["n"] -= 1
                return self._send(503, {})
            kind, _, rid = path.partition("/")
            if kind == "recording" and not rid:
                return self._send(200, {"recordings": _search(q["query"])})
            if kind == "recording":
                return self._send(200, _songs[rid]) if rid in _songs else self._send(404, {})
            return self._send(200, {"label-info": [{"label": {"name": "Found Label"}}], "release-group": {}})
        if src == "caa":
            return self._send(200, _picture(), "image/jpeg")
        if q.get("list") == "search":
            return self._send(200, {"query": {"search": [{"title": "Q1"}] if "P435" in q["srsearch"] else []}})
        if "claims" in q.get("props", ""):
            link = lambda i: [{"mainsnak": {"datavalue": {"value": {"id": i}}}}]  # noqa: E731
            return self._send(200, {"entities": {"Q1": {"labels": {}, "claims": {"P86": link("Q2"), "P870": link("Q3")}}}})
        return self._send(200, {"entities": {"Q2": {"labels": {"en": {"value": "Ada Composer"}}}, "Q3": {"labels": {"en": {"value": "piano"}}}}})


def start(port: int = 0) -> int:
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv.server_address[1]


if __name__ == "__main__":
    if len(sys.argv) > 2:
        LENGTH["s"] = int(sys.argv[2])
    start(int(sys.argv[1]))
    threading.Event().wait()
