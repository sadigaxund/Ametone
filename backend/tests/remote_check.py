"""Remote-library guard (docs/desktop-and-storage.md, step 1).

Usage: python backend/tests/remote_check.py [owner_url]   (default http://127.0.0.1:8000)

Needs a running owner (a backend with --save-dir) holding at least two tracks, started with LIBRARY_WRITE_DELAY=0
(the save step reads the owner's sidecars from disk; library writes otherwise wait in memory up to 15 minutes). The script starts two relays to the
owner, a "home" one and a "public" one that refuses requests without the Access token (like Cloudflare Access), and
a remote backend (no save dir, temporary cache) pointed at both. Then it browses, plays and edits through the
remote backend, cuts the home relay, brings it back, cuts both, and checks each step. Takes about two minutes; needs ffmpeg.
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
H = httpx.Client()


def check(name: str, ok: bool, info: str = "") -> None:
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{info}]" if info and not ok else ""))


def main() -> int:
    owner_port = urlparse(OWNER).port or 80
    home, public = Relay(free_port(), owner_port, False), Relay(free_port(), owner_port, True)
    home.up()
    public.up()
    port, cache = free_port(), tempfile.mkdtemp(prefix="ametone-remote-")
    R = f"http://127.0.0.1:{port}"
    H.headers["Referer"] = R + "/"  # as that server's own page: it serves nothing else (SRV-41)
    env = {**os.environ, "CACHE_DIRECTORY": cache,"AMETONE_AUTH": "off", 
           "REMOTE_URLS": f"http://127.0.0.1:{home.port},http://127.0.0.1:{public.port}",
           "REMOTE_ACCESS_ID": TOKEN[0], "REMOTE_ACCESS_SECRET": TOKEN[1]}
    env.pop("SAVE_DIRECTORY", None)
    proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--port", str(port), "--host", "127.0.0.1"],
                            cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                H.get(R + "/config", timeout=1)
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
    g = lambda base, path, **k: H.get(base + path, timeout=30, **k)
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
    r = H.patch(f"{R}/library/{t['id']}/favorite", json={"favorite": not fav}, timeout=30)
    now = next(x for x in g(OWNER, "/library").json()["items"] if x["id"] == t["id"])
    check("a change reaches the owner", r.status_code == 200 and bool(now["favorite"]) == (not fav), f"{r.status_code}")
    H.patch(f"{R}/library/{t['id']}/favorite", json={"favorite": fav}, timeout=30)

    # 3. saving: rendered here, stored by the owner
    save_checks(R)

    # 4. offline tracks are the page's (browser offline engine): this backend passes the plan through, keeps no audio
    plan = g(OWNER, "/cache-plan").json()["tracks"]
    # An owner whose cache shares the library's drive keeps no cached copies, so its plan is empty (the demo); the
    # step that needs a planned track says it is skipped instead of failing.
    first = plan[0] if plan else None
    if first is None:
        print("SKIP the planned-track step: this owner plans no cached copies (its cache is on the library's drive)")
    check("cache plan passes through to the owner", g(R, "/cache-plan").json()["tracks"] == plan)
    check("config reports the owner's Compact copies", g(R, "/config").json().get("compact") == g(OWNER, "/config").json().get("compact"))
    check("no audio copy kept here", not os.path.exists(os.path.join(cache, "remote", "offline")))

    # 5. away from home: the home address stops answering, the public one needs the token
    home.down()
    public.seen.clear()
    check("library still loads with home gone", g(R, "/library").json() == g(OWNER, "/library").json())
    c = lib()
    check("moved to the public address", c["server"].endswith(f":{public.port}") and c["online"], json.dumps(c))
    check("public address got the token on every request", public.seen and all(s.startswith("ok ") for s in public.seen),
          "; ".join(public.seen[:4]))
    secret = next(s for s in g(R, "/settings").json()["settings"] if s["key"] == "remote_access_secret")
    check("the secret never reaches the UI", secret["value"] is True and TOKEN[1] not in g(R, "/settings").text)

    # 6. home answers again: back within one probe interval, with no request needed
    home.up()
    t0 = time.time()
    while time.time() - t0 < 75 and not lib()["server"].endswith(f":{home.port}"):
        time.sleep(2)
    check(f"back home by itself ({time.time() - t0:.0f} s)", lib()["server"].endswith(f":{home.port}"))

    # 7. network cut
    home.down()
    public.down()
    r = g(R, "/library")
    check("library list served offline, marked", r.status_code == 200 and r.json() == g(OWNER, "/library").json()
          and r.headers.get("x-ametone-offline") == "1", f"{r.status_code}")
    check("config says offline", lib()["online"] is False, json.dumps(lib()))
    if first is not None:
        r = g(R, f"/library/{first['id']}/audio")
        check("audio answers 503 offline (the page's own offline storage plays it)", r.status_code == 503, f"{r.status_code}")
    r = H.patch(f"{R}/library/{t['id']}/favorite", json={"favorite": fav}, timeout=30)
    check("changes are refused offline (503)", r.status_code == 503, f"{r.status_code}")

    # 8. network back
    home.up()
    public.up()
    # While the owner is away a request looks for it at most every PROBE_GAP_S (10 s, d43eef7), so the first
    # requests after the network returns may still get stored answers; within that gap one comes back live.
    t0 = time.time()
    while True:
        r = g(R, "/library")
        if (r.status_code == 200 and "x-ametone-offline" not in r.headers and lib()["online"]) or time.time() - t0 > 15:
            break
        time.sleep(1)
    check(f"online again on a request within the look-again gap ({time.time() - t0:.0f} s)", r.status_code == 200
          and "x-ametone-offline" not in r.headers and lib()["online"], f"{r.status_code}")


def pcm(path: str) -> str:
    """md5 of the decoded samples."""
    return subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "md5", "-"], capture_output=True, text=True).stdout


def tags(path: str) -> dict:
    """ID3 frames, without the ones naming the source (an upload's source is a path on that backend)."""
    from mutagen.id3 import ID3
    return {k: str(v) for k, v in ID3(path).items() if not k.startswith("COMM") and k != "TXXX:source_url"}


def save(base: str, source_id: str, eq: str) -> dict:
    q = {"source_id": source_id, "output_format": "mp3", "trim_silence": "false", "meta_title": "Remote Check Tone",
         "meta_artist": "Ametone Check", "meta_album": "Checks", "meta_genre": "Test", "meta_year": "2026",
         "fx": json.dumps({"eq_preset": eq})}
    body = {"metadata_json": json.dumps({"custom_tags": [{"key": "Mood", "value": "Calm"}]})}
    r = H.post(base + "/save", params=q, json=body, timeout=600)
    out = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
    return {**out, "code": r.status_code}


def save_checks(R: str) -> None:
    """Desktop step 2: a save through the remote backend matches a save on the owner; a re-save updates in place."""
    tmp = tempfile.mkdtemp(prefix="ametone-tone-")
    tone = os.path.join(tmp, "tone.mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=12", "-b:a", "192k", tone],
                   check=True)
    # The same audio in another file: an upload's id comes from its content (01580e6), so the owner's own save needs a
    # different file to make a sibling track to compare with.
    twin = os.path.join(tmp, "twin.mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-i", tone, "-c", "copy", "-metadata", "comment=twin", twin], check=True)
    up = lambda base, path=tone: H.post(base + "/upload", files={"file": ("tone.mp3", open(path, "rb"))}, timeout=120).json()
    lib_dir = H.get(OWNER + "/config", timeout=10).json()["save_directory"]
    items = lambda: H.get(OWNER + "/library", timeout=30).json()["items"]
    mine = lambda: [x for x in items() if x["title"] == "Remote Check Tone"]
    side = lambda tid: json.load(open(os.path.join(lib_dir, ".ametone", "meta", f"{tid}.json")))
    audio = lambda sc: open(os.path.join(lib_dir, sc["rel_path"]), "rb").read()
    for x in mine():  # leftovers of an interrupted run
        H.delete(f"{OWNER}/library/{x['id']}", timeout=30)
    before = len(items())
    try:
        sid = up(R)["video_id"]
        r = save(R, sid, "Bass Boost")
        check("save through the remote backend succeeds", r["code"] == 200 and r.get("browser_download") is False,
              json.dumps(r)[:300])
        hits = mine()
        check("the track is in the owner's library", len(hits) == 1 and len(items()) == before + 1, f"{len(hits)}")
        if len(hits) != 1:
            return
        tid = hits[0]["track_id"]
        s_remote = side(tid)
        a_remote = audio(s_remote)
        check("the owner archived the original", H.get(f"{OWNER}/library/originals/{sid}", timeout=10).json()["exists"]
              and s_remote["original_rel"])

        r = save(OWNER, up(OWNER, twin)["video_id"], "Bass Boost")  # another upload id: a sibling track on the owner
        other = next(x for x in mine() if x["track_id"] != tid)
        s_owner = side(other["track_id"])
        ident = {"created_at", "updated_at", "track_id", "youtube_id", "source_url", "original_rel", "rel_path", "filename"}
        # Effects from a remote backend pass clean_effects, which leaves out empty values (an unset cut): read with
        # .get, missing and None are the same.
        drop_none = lambda v: {k: x for k, x in v.items() if x is not None} if isinstance(v, dict) else v  # noqa: E731
        diff = [k for k in set(s_owner) | set(s_remote) if k not in ident and drop_none(s_owner.get(k)) != drop_none(s_remote.get(k))]
        check("the sidecar matches a save on the owner (apart from identity)", not diff, str(diff))
        p_owner, p_remote = (os.path.join(lib_dir, x["rel_path"]) for x in (s_owner, s_remote))
        check("the audio decodes to the same samples as a save on the owner", pcm(p_owner) == pcm(p_remote))
        t_owner, t_remote = tags(p_owner), tags(p_remote)
        check("the tags match a save on the owner (apart from the source)", t_owner == t_remote,
              str({k: (t_owner.get(k), t_remote.get(k)) for k in set(t_owner) | set(t_remote) if t_owner.get(k) != t_remote.get(k)})[:300])
        H.delete(f"{OWNER}/library/{other['id']}", timeout=30)

        r = save(R, sid, "Treble Boost")
        s_again = side(tid)
        check("a re-save from the remote backend updates it in place",
              r["code"] == 200 and len(mine()) == 1 and s_again["effects"]["fx"]["eq_preset"] == "Treble Boost"
              and audio(s_again) != a_remote and s_again["created_at"] == s_remote["created_at"],
              json.dumps(s_again.get("effects", {}).get("fx", {}))[:200])
        left = sorted(f for f in os.listdir(lib_dir) if f.startswith("Remote Check Tone"))
        check("no file left behind in the library", left == [s_again["rel_path"]], str(left))
        r = H.delete(f"{R}/library/{hits[0]['id']}", timeout=30)
        check("delete through the remote backend", r.status_code == 200 and len(items()) == before, f"{r.status_code}")
    finally:
        for x in mine():
            H.delete(f"{OWNER}/library/{x['id']}", timeout=30)


if __name__ == "__main__":
    sys.exit(main())
