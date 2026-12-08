"""
Playlists survive a server start: smart playlists (a rule, no listed tracks) and new empty playlists were deleted by
the start-up clean-up, with their covers (owner, 2026-12-07: two smart playlists gone the next day).

Starts its own server twice on a throwaway folder; your library and server are not touched.
Usage: python backend/tests/playlists_survive_check.py
"""
import base64
import io
import os
import socket
import subprocess
import sys
import tempfile
import time

import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


def serve(lib, cache):
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1"}
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                         env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    for _ in range(60):
        try:
            c.get("/config", timeout=1)
            break
        except httpx.HTTPError:
            time.sleep(0.5)
    return p, c


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-plsurvive-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    from PIL import Image
    buf = io.BytesIO(); Image.new("RGB", (64, 64), (200, 40, 40)).save(buf, "JPEG")
    cover = base64.b64encode(buf.getvalue()).decode()
    p, c = serve(lib, cache)
    try:
        smart = c.post("/playlists", json={"name": "Six Violins", "kind": "dynamic", "cover_base64": cover,
                                           "filters": [{"field": "Reference", "op": "contains", "value": "Six Violins"}]}).json()
        empty = c.post("/playlists", json={"name": "New Playlist"}).json()
        c.post("/library/write-now")
    finally:
        p.terminate(); p.wait(10)
    p, c = serve(lib, cache)
    try:
        ids = {x["id"]: x for x in c.get("/playlists").json()["items"]}
        check("a smart playlist survives a restart", smart["id"] in ids, list(ids))
        check("its rule is kept", ids.get(smart["id"], {}).get("filters") == smart["filters"], ids.get(smart["id"]))
        check("its cover is kept", c.get(f"/playlists/{smart['id']}/cover").status_code == 200)
        check("a new empty playlist survives a restart", empty["id"] in ids, list(ids))
    finally:
        p.terminate(); p.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
