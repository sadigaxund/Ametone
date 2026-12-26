"""Batch Edit keeps the order and each track's own separator, and custom values split only at that separator (IMP-48).
Usage: python backend/tests/batch_edit_check.py   (project venv, ffmpeg; starts its own server)"""
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time

import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FAILED = []


def check(ok: bool, what: str, got=None) -> None:
    print("ok  " if ok else "FAIL", what, "" if ok else got)
    if not ok:
        FAILED.append(what)


def main() -> None:
    tmp = tempfile.mkdtemp(prefix="ametone-batch-")
    lib = os.path.join(tmp, "lib")
    os.makedirs(lib)
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    env = {k: v for k, v in os.environ.items() if k not in ("SAVE_DIRECTORY", "REMOTE_URLS", "AMETONE_PLUGINS")}
    env.update(AMETONE_NO_PLUGIN_UPDATE="1", AMETONE_NO_DEFAULT_PLUGINS="1", AMETONE_AUTH="off")
    srv = subprocess.Popen([sys.executable, os.path.join(ROOT, "backend/main.py"), "--save-dir", lib, "--cache-dir", os.path.join(tmp, "cache"),
                            "--host", "127.0.0.1", "--port", str(port)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=60)
    try:
        for _ in range(100):
            try:
                if c.get("/config").status_code == 200:
                    break
            except httpx.HTTPError:
                time.sleep(0.3)
        ids = {}
        for n, sep in enumerate((";", "|", ",")):
            src = os.path.join(tmp, f"song{n}.mp3")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"sine={300 + n * 90}:d=3", src], check=True)
            with open(src, "rb") as fh:
                c.post("/library/import", files={"files": (f"song{n}.mp3", fh)}).raise_for_status()
            i = ids[sep] = next(x["id"] for x in c.get("/library").json()["items"] if x["title"] == f"song{n}")
            c.patch(f"/library/{i}", json={
                "title": f"song{n}", "artists": ["Zoe", "Mia", "Anna"], "genres": ["Rock", "Blues", "Jazz"], "albums": ["Two", "One"], "delimiter": sep,
                "custom_tags": [{"key": "Mood", "value": sep.join(["Night", "Calm"])},
                                {"key": "Label", "value": "Smith, Jones & Co" if sep != "," else "Plain"}]}).raise_for_status()

        def names(sep: str) -> str:
            c.post("/library/write-now")
            return c.get(f"/library/{ids[sep]}").json()["rel_path"]

        def batch(**body) -> int:
            return c.post("/library/batch-edit", json=body).raise_for_status().json()["affected"]

        before = names(";")
        check("Zoe, Mia, Anna" in before, "the main artist is first in the file's name", before)
        batch(op="rename_key", key="Label", new_key="House")
        check(names(";") == before, "renaming a tag keeps the artists' order", names(";"))
        check(batch(op="replace_value", field="artist", match="mia", replace="Mia Lee") == 3, "a value inside a list is found on every track")
        check("Zoe, Mia Lee, Anna" in names(";"), "replacing inside the list keeps its order", names(";"))
        batch(op="replace_value", field="genre", match="blues", replace="")
        check("Zoe, Mia Lee, Anna" in names("|"), "removing a genre keeps the artists' order", names("|"))
        with_mood = batch(op="replace_value", field="Mood", match="calm", replace="Quiet")
        check(with_mood == 3, "a custom value is found whatever the separator", with_mood)
        for sep, i in ids.items():
            got = c.get(f"/library/{i}").json()["custom_fields"]["Mood"]
            check(got == sep.join(["Night", "Quiet"]), f"replacing keeps the separator {sep}", got)
        check(batch(op="replace_value", field="House", match="Smith", replace="X") == 0, "a value with a comma is one value for Batch Edit")
        said = c.get("/suggestions", params={"field": "House", "limit": 20}).json()["suggestions"]
        check(sorted(said) == ["Plain", "Smith, Jones & Co"], "a value with a comma is one suggestion", said)
        said = c.get("/suggestions", params={"field": "Mood", "limit": 20}).json()["suggestions"]
        check(sorted(said) == ["Night", "Quiet"], "joined values are suggested one by one", said)
        rows = {x["id"]: x.get("delimiter") for x in c.get("/library").json()["items"]}
        check(all(rows[i] == sep for sep, i in ids.items()), "every row names its separator", rows)
        for value, count in (("Smith, Jones & Co", 2), ("Smith", 0)):
            r = c.post("/shares", json={"kind": "group", "ref": f"House\0{value}", "title": "G", "duration": "24h"})
            got = len(r.json().get("track_ids") or []) if r.status_code == 200 else 0
            check(got == count, f"a Shared list of the group {value}: {count} tracks", (r.status_code, r.text[:200]))
    finally:
        srv.terminate()
        srv.wait()
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"{len(FAILED)} failed" if FAILED else "all good")
    sys.exit(1 if FAILED else 0)


if __name__ == "__main__":
    main()
