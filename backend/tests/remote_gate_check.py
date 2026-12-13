"""
Remote-library mode passes library routes to the owner with its own stored sign-in, so it must only do that for
someone it would let in itself, and only for plain library paths (never /library/../settings).

Starts a throwaway owner and a remote-mode backend in front of it; nothing of yours is touched.
Usage: python backend/tests/remote_gate_check.py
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


def port() -> int:
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close()
    return p


def serve(env, p):
    proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(p)],
                            env={**os.environ, "AMETONE_NO_DEFAULT_PLUGINS": "1", "AMETONE_AUTH": "off", **env}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{p}", timeout=20, headers={"Referer": f"http://127.0.0.1:{p}/"})  # as its page
    for _ in range(60):
        try:
            c.get("/config", timeout=1)
            break
        except httpx.HTTPError:
            time.sleep(0.5)
    return proc, c


def raw(p, line, headers=""):
    s = socket.create_connection(("127.0.0.1", p), timeout=20)
    s.sendall(f"{line} HTTP/1.1\r\nHost: 127.0.0.1\r\nReferer: http://127.0.0.1/\r\nConnection: close\r\n{headers}\r\n".encode())
    data = b""
    while chunk := s.recv(65536):
        data += chunk
    s.close()
    head, _, body = data.partition(b"\r\n\r\n")
    return int(head.split()[1]), body


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-rgate-")
    os.makedirs(os.path.join(tmp, "owner"))
    po, pr = port(), port()
    owner, oc = serve({"SAVE_DIRECTORY": os.path.join(tmp, "owner"), "CACHE_DIRECTORY": os.path.join(tmp, "oc")}, po)
    env = {"CACHE_DIRECTORY": os.path.join(tmp, "rc"), "REMOTE_URLS": f"http://127.0.0.1:{po}"}
    env.pop("SAVE_DIRECTORY", None)
    os.environ.pop("SAVE_DIRECTORY", None)
    relay, rc = serve(env, pr)
    try:
        for _ in range(20):
            if rc.get("/library").status_code == 200:
                break
            time.sleep(0.5)
        check("this machine gets the owner's library", rc.get("/library").status_code == 200)
        st, _ = raw(pr, "GET /library", "CF-Connecting-IP: 203.0.113.9\r\n")
        check("through a tunnel it does not (sign-in off here)", st == 403, st)
        oc.patch("/settings", json={"preview_cache_gb": 7.5}).raise_for_status()  # a value only the owner has
        for label, path in (("/library/../settings", "/library/../settings"), ("with the dots encoded", "/library/%2e%2e/settings"),
                            ("with a backslash", "/library/..%5csettings")):
            st, body = raw(pr, f"GET {path}")
            check(f"{label} is not passed to the owner", b"7.5" not in body, (st, body[:160]))
    finally:
        relay.terminate(); owner.terminate(); relay.wait(10); owner.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
