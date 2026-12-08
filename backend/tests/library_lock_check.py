"""
One server per library folder (SRV-28): a second server on a folder in use refuses to start and says who holds it;
once the first stops, the folder is free again.

Starts its own servers on a throwaway folder; your library and server are not touched.
Usage: python backend/tests/library_lock_check.py
"""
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


def start(lib, cache):
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1"}
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                         env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for _ in range(40):
        if p.poll() is not None:
            return p, None
        try:
            httpx.get(f"http://127.0.0.1:{port}/config", timeout=1)
            return p, port
        except httpx.HTTPError:
            time.sleep(0.5)
    return p, None


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-lock-")
    lib = os.path.join(tmp, "music")
    os.makedirs(lib)
    a, pa = start(lib, os.path.join(tmp, "c1"))
    try:
        check("the first server starts", pa is not None)
        b, pb = start(lib, os.path.join(tmp, "c2"))
        out = b.stdout.read() if b.poll() is not None else ""
        if b.poll() is None:
            b.terminate(); b.wait(10)
        check("a second server on the same folder does not start", pb is None, pb)
        check("and says another server is using it", "Another Ametone server is using this library folder" in out, out[-300:])
    finally:
        a.terminate(); a.wait(10)
    c, pc = start(lib, os.path.join(tmp, "c2"))
    check("after the first stops, the folder is free", pc is not None)
    c.terminate(); c.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
