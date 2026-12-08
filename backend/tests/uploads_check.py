"""
Uploads (uploads.py): the Largest Upload limit, and uploads in pieces (for tunnels that take at most 100 MB a
request) taken by /upload and /library/import.

Starts its own server on a throwaway folder (needs ffmpeg); your library and server are not touched.
Usage: python backend/tests/uploads_check.py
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


def raw_status(port, head):
    """Send only a request head (claiming a big body) and read the status line: the server must answer before the body."""
    s = socket.create_connection(("127.0.0.1", port), timeout=10)
    s.sendall(head.encode())
    line = s.recv(200).split(b"\r\n")[0].decode()
    s.close()
    return int(line.split()[1])


def main() -> int:
    tmp = tempfile.mkdtemp(prefix="ametone-uploads-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(lib)
    flac = os.path.join(tmp, "song.flac")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=f=330:d=6", "-metadata", "title=Piece Song",
                    "-metadata", "artist=Tester", flac], check=True)
    data = open(flac, "rb").read()
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_AUTH": "off", "AMETONE_NO_DEFAULT_PLUGINS": "1", "UPLOAD_MAX_GB": "0.5"}
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=60)
    try:
        for _ in range(60):
            try:
                c.get("/config", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        big = 600 * 1024 * 1024
        st = raw_status(port, f"POST /library/import HTTP/1.1\r\nHost: x\r\nContent-Type: multipart/form-data; boundary=b\r\nContent-Length: {big}\r\n\r\n")
        check("an upload over Largest Upload is refused before it is read", st == 413, st)
        r = c.post("/uploads", json={"name": "huge.flac", "size": big})
        check("so is a piece-wise one announced too large", r.status_code == 413, r.status_code)
        st = raw_status(port, f"PUT /uploads/0123456789abcdef01234567?offset=0 HTTP/1.1\r\nHost: x\r\nContent-Length: {100 * 1024 * 1024}\r\n\r\n")
        check("a piece over 64 MB is refused", st == 413, st)
        r = c.post("/uploads", json={"name": "Album/song.flac", "size": len(data)})
        up = r.json()
        check("an upload in pieces starts", r.status_code == 200 and len(up.get("id", "")) == 24, r.text)
        half = len(data) // 2
        r = c.put(f"/uploads/{up['id']}?offset=0", content=data[:half])
        check("first piece", r.status_code == 200 and r.json()["received"] == half, r.text)
        r = c.put(f"/uploads/{up['id']}?offset=0", content=data[:half])
        check("a piece at the wrong place is refused (409)", r.status_code == 409, r.status_code)
        r = c.post("/library/import", data={"staged": up["id"]})
        check("an unfinished upload cannot be imported", r.status_code == 409, r.status_code)
        c.put(f"/uploads/{up['id']}?offset={half}", content=data[half:])
        r = c.post("/library/import", data={"staged": up["id"]})
        check("the finished upload imports", r.status_code == 200 and r.json().get("imported"), r.text[:300])
        titles = [it["title"] for it in c.get("/library").json()["items"]]
        check("and is in the library", "Piece Song" in titles, titles)
        check("its folder kept", os.path.isdir(os.path.join(lib, "Album")), os.listdir(lib))
        r = c.post("/library/import", data={"staged": up["id"]})
        check("a staged upload is used once", r.status_code == 404, r.status_code)
        r = c.post("/uploads", json={"name": "song.flac", "size": len(data)}); uid = r.json()["id"]
        c.put(f"/uploads/{uid}?offset=0", content=data)
        r = c.post("/upload", data={"staged": uid})
        check("Import's /upload takes a staged file too", r.status_code == 200 and r.json().get("title"), r.text[:300])
        check("a made-up id is refused", c.put("/uploads/../../etc?offset=0", content=b"x").status_code in (404, 405)
              and c.post("/upload", data={"staged": "zzzz"}).status_code == 404)
        import json as _j
        for vid in ("*", "a?b", "../x", "[ab]"):
            r = c.post("/library/upload", data={"meta": _j.dumps({"video_id": vid, "filename_base": "X - Y"})}, files={"audio": ("a.flac", data)})
            check(f"an uploaded track's id {vid!r} is refused", r.status_code == 400, r.status_code)
        check("a source id that is not one is refused", c.get("/preview/info", params={"source_id": "*"}).status_code == 400)
        check("so is an originals check by pattern", c.get("/library/originals/*").status_code == 400)
    finally:
        srv.terminate(); srv.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
