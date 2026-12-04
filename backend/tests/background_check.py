"""
Your own background image (docs/plan.md phase 11): upload, size cap, brightness, blurred copies, removal.

Starts its own server on a throwaway library; nothing of yours is touched.
Usage: python backend/tests/background_check.py   (project venv; a few seconds)
"""
import base64
import io
import os
import shutil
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


def main() -> int:
    from PIL import Image
    tmp = tempfile.mkdtemp(prefix="ametone-bg-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    port = (lambda s: (s.bind(("127.0.0.1", 0)), s.getsockname()[1], s.close())[1])(socket.socket())
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache}
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    try:
        for _ in range(60):
            try:
                c.get("/config")
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        check("none at first", c.get("/background").json()["has"] is False)
        b = io.BytesIO()
        Image.new("RGB", (5000, 2500), (235, 235, 230)).save(b, "JPEG")
        r = c.put("/background", json={"image_base64": base64.b64encode(b.getvalue()).decode()}).json()
        check("kept at most 3840 px wide", r.get("width") == 3840 and r.get("height") == 1920, r)
        check("a light image measures light", (r.get("brightness") or 0) > 0.85, r.get("brightness"))
        img = c.get(f"/backgrounds/{r['who']}/image")
        check("the image is served", img.status_code == 200 and img.content[:2] == b"\xff\xd8", img.status_code)
        bl = c.get(f"/backgrounds/{r['who']}/image", params={"blur": 12})
        w = Image.open(io.BytesIO(bl.content)).width if bl.status_code == 200 else 0
        check("a blurred copy at 1920 wide", w == 1920, (bl.status_code, w))
        check("a bad image is refused", c.put("/background", json={"image_base64": "bm9wZQ=="}).status_code == 422)
        c.delete("/background")
        check("removed", c.get("/background").json()["has"] is False and c.get(f"/backgrounds/{r['who']}/image").status_code == 404)
    finally:
        srv.terminate()
        srv.wait(10)
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
