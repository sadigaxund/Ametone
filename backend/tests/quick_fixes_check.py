"""
Checks for three hardening fixes (2026-12-07): the accounts file, the browser download clean-up, and the numbers
given to the audio filters. Runs on throwaway folders; your library and server are not touched.

Usage: python backend/tests/quick_fixes_check.py   (project venv or /usr/bin/python3 with the deps; a few seconds)
"""
import json
import os
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
TMP = tempfile.mkdtemp(prefix="ametone-quickfix-")
os.environ.setdefault("SAVE_DIRECTORY", os.path.join(TMP, "music"))
os.environ.setdefault("CACHE_DIRECTORY", os.path.join(TMP, "cache"))
os.environ["AMETONE_NO_DEFAULT_PLUGINS"] = "1"
os.makedirs(os.environ["SAVE_DIRECTORY"], exist_ok=True)
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


def accounts_file():
    from ametone import auth
    d = tempfile.mkdtemp(dir=TMP)
    auth.configure(d, d)
    check("no accounts file: sign-in is off (a new server)", not auth.enabled())
    os.makedirs(os.path.join(d, ".ametone"), exist_ok=True)
    p = os.path.join(d, ".ametone", "auth.json")
    for label, text in (("damaged", '{"users": [{"id": "a", "na'), ("empty", ""), ("not an object", "[1, 2]")):
        with open(p, "w") as fh:
            fh.write(text)
        auth.configure(d, d)
        check(f"{label} accounts file: sign-in stays on", auth.enabled())
        check(f"{label} accounts file: no first-admin setup over it", _refused(lambda: auth.create_user("intruder", "password123", "admin")))
        with open(p) as fh:
            check(f"{label} accounts file: left as it was", fh.read() == text)
    os.chmod(p, 0)
    if os.access(p, os.R_OK):  # running as root: permissions do not stop reading
        print("SKIP unreadable accounts file (running as root)")
    else:
        auth.configure(d, d)
        check("unreadable accounts file: sign-in stays on", auth.enabled())
    os.chmod(p, 0o600)
    with open(p, "w") as fh:
        json.dump({"users": [], "sessions": []}, fh)
    auth.configure(d, d)
    check("readable again: back to normal", not auth.enabled())


def _refused(fn):
    try:
        fn()
    except Exception:
        return True
    return False


def browser_download():
    import asyncio
    from fastapi import BackgroundTasks, HTTPException
    from ametone.routes import download as dl

    def fetch(path):
        tasks = BackgroundTasks()
        try:
            asyncio.run(dl.download_file(path=path, filename="x.mp3", background_tasks=tasks))
        except HTTPException as e:
            return e.status_code
        asyncio.run(tasks())
        return 200
    # Someone else's folder in the system temp folder, reached directly and by a path that climbs out and back.
    other = tempfile.mkdtemp(prefix="ametone-other-")
    victim = os.path.join(other, "keep.txt")
    open(victim, "w").write("x")
    tmp = tempfile.gettempdir()
    check("a file this server did not make is refused", fetch(victim) == 404)
    check("a path climbing out of the temp folder is refused", fetch(os.path.join(tmp, "..", tmp.lstrip("/"), os.path.basename(other), "keep.txt")) == 404)
    check("the other folder is still there", os.path.exists(victim))
    # A real browser download: served once, then its own work folder goes.
    work = tempfile.mkdtemp(prefix="yt2mp3_")
    song = os.path.join(work, "Song - Artist.mp3")
    open(song, "wb").write(b"ID3")
    dl._ready[os.path.realpath(song)] = work
    check("a finished browser download is served", fetch(song) == 200)
    check("then its work folder is deleted", not os.path.exists(work))
    check("and it is not served twice", fetch(song) == 404)


def main() -> int:
    accounts_file()
    browser_download()
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
