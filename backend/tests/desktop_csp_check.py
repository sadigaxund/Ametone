"""
The page's Content Security Policy (SHR-25): the desktop app's own server (it has a launch token) lets its window
fetch and play from other servers, for other people's share links; a server's page for browsers reaches only itself.
Scripts are the page's own files in both.

Starts its own servers on throwaway folders; yours are not touched.
Usage: python backend/tests/desktop_csp_check.py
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


def page_csp(extra_env: dict, headers: dict) -> str:
    tmp = tempfile.mkdtemp(prefix="ametone-csp-")
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    env = {**os.environ, "CACHE_DIRECTORY": os.path.join(tmp, "cache"), "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1", **extra_env}
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                r = httpx.get(f"http://127.0.0.1:{port}/", headers=headers, timeout=2)
                if r.status_code < 500 or "content-security-policy" in r.headers:
                    return r.headers.get("content-security-policy", "")
            except httpx.HTTPError:
                time.sleep(0.5)
        return ""
    finally:
        srv.terminate(); srv.wait(10)


def directive(csp: str, name: str) -> str:
    return next((d.strip() for d in csp.split(";") if d.strip().startswith(name + " ")), "")


def main() -> int:
    plain = page_csp({}, {})
    check("a server's page reaches only itself", directive(plain, "connect-src") == "connect-src 'self'", plain)
    check("a server's page plays only its own audio", directive(plain, "media-src") == "media-src 'self' data: blob:", plain)
    desk = page_csp({"AMETONE_LAUNCH_TOKEN": "t0ken-for-the-check"}, {"Cookie": "ametone_launch=t0ken-for-the-check"})
    check("the desktop app's page may fetch from other servers", "https:" in directive(desk, "connect-src") and "http:" in directive(desk, "connect-src"), desk)
    check("the desktop app's page may play from other servers", "https:" in directive(desk, "media-src"), desk)
    check("the desktop app's page still runs only its own scripts", directive(desk, "script-src") == "script-src 'self'", desk)
    check("the desktop app's page is still never framed", "frame-ancestors 'none'" in desk, desk)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
