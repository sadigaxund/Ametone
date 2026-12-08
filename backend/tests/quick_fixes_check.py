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
os.environ.setdefault("AMETONE_AUTH", "off")  # no first-start setup in these checks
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


def effect_numbers():
    from ametone.render import clean_effects, merge_effects
    bad = {"silence_thresh": "-40dB,anullsrc", "normalize_i": "-16:print_format=json,volume=9", "start_time": "0,volume=9",
           "end_time": "nan", "enhance_intensity": "inf", "eq_preset": "x,volume=9", "enhance_mode": ["Vocal"],
           "trim_silence": "yes", "fx": {"bass": 99, "reverb": "x,volume=9"}}
    e = clean_effects(bad)
    check("effect numbers become numbers", all(isinstance(e.get(k), float) for k in ("silence_thresh", "normalize_i", "enhance_intensity")), e)
    check("text in a number gives the default", e["silence_thresh"] == -40.0 and e["normalize_i"] == -16.0, e)
    check("a cut that is not a number is dropped", "start_time" not in e and "end_time" not in e, e)
    check("infinity gives the default", e["enhance_intensity"] == 1.5, e)
    check("unknown preset names are dropped", e["eq_preset"] is None and e["enhance_mode"] is None, e)
    check("the full effect set is clamped", e["fx"]["bass"] == 12 and e["fx"].get("reverb", "") == "", e["fx"])
    check("numbers out of range are clamped", clean_effects({"silence_thresh": -500, "normalize_i": 40})["silence_thresh"] == -90, "")
    m = merge_effects({"start_time": 5, "eq_preset": "Bass Boost", "note": "kept"}, {"normalize_i": "x", "start_time": None, "silly": 1})
    check("a merge keeps other stored keys and drops unknown changes", m.get("note") == "kept" and "silly" not in m and "start_time" not in m, m)
    check("nothing but digits reaches a filter", not any(isinstance(v, str) and any(c in v for c in ",:;=[]") for v in e.values()), e)


def plugin_cover():
    """Covers come from the source plugin's cover(url); the core fetches nothing itself."""
    from ametone import sources

    class Fake:
        api, id, name = 1, "fake", "Fake"
        def __init__(self, data): self.data = data
        def item_id(self, url): return "fake-1" if url.startswith("fake:") else None
        def cover(self, url):
            if isinstance(self.data, Exception):
                raise self.data
            return self.data
    saved = dict(sources._sources)
    try:
        for label, data, want in (("a plugin's picture is used", b"\xff\xd8pic", b"\xff\xd8pic"),
                                  ("a failing plugin gives no cover", RuntimeError("down"), None),
                                  ("something not a picture gives no cover", "text", None),
                                  ("an empty answer gives no cover", b"", None)):
            sources._sources.clear()
            sources._sources["fake"] = Fake(data)
            check(label, sources.cover("fake:1") == want)
        nocover = Fake(b"x")
        del Fake.cover
        sources._sources["fake"] = nocover
        check("a plugin without cover() gives no cover", sources.cover("fake:1") is None)
    finally:
        sources._sources.clear()
        sources._sources.update(saved)
    import inspect
    from ametone import render
    check("the core opens no web address for covers", "urlopen" not in inspect.getsource(render))


def import_folders():
    """Imported files keep their subfolders, never outside the library or inside its hidden data folder."""
    from ametone.routes.library import _import_folder
    from ametone.config import DOWNLOAD_DIR
    root = os.path.realpath(DOWNLOAD_DIR)
    for raw in ("\t../\t../etc/x.mp3", " ../x.mp3", "A/\t.ametone/meta/x.mp3", "../../x.mp3"):
        f = os.path.realpath(_import_folder(raw))
        check(f"import folder {raw!r} stays inside the library", f == root or f.startswith(root + os.sep), f)
        check(f"import folder {raw!r} is not in a hidden folder", ".ametone" not in f.split(os.sep), f)
    check("subfolders kept", _import_folder("Album/CD1/01.flac").endswith(os.path.join("Album", "CD1")))


def main() -> int:
    accounts_file()
    browser_download()
    effect_numbers()
    plugin_cover()
    import_folders()
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
