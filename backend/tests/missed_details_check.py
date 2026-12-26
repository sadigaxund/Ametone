"""Details that never reached a file (the record has the year as a number) are written at the start, with the cover kept; a
rebuild whose tags cannot be written leaves the file as it was (IMP-83).
Usage: python backend/tests/missed_details_check.py   (project venv, ffmpeg)"""
import os
import shutil
import subprocess
import sys
import tempfile

tmp = tempfile.mkdtemp(prefix="ametone-missed-")
os.environ.update(SAVE_DIRECTORY=os.path.join(tmp, "lib"), CACHE_DIRECTORY=os.path.join(tmp, "cache"), AMETONE_NO_DEFAULT_PLUGINS="1")
os.makedirs(os.environ["SAVE_DIRECTORY"])
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from mutagen.id3 import APIC, ID3, TIT2  # noqa: E402

from ametone import render, store, writeback  # noqa: E402
from ametone.config import DOWNLOAD_DIR, db, ensure_cache_dirs  # noqa: E402

FAILED = []


def check(ok: bool, what: str) -> None:
    print("ok  " if ok else "FAIL", what)
    if not ok:
        FAILED.append(what)


try:
    ensure_cache_dirs()
    os.makedirs(store.META_DIR, exist_ok=True)
    path = os.path.join(DOWNLOAD_DIR, "Old.mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=440:d=3", path], check=True)
    t = ID3()
    t.add(TIT2(encoding=3, text="Old"))
    t.add(APIC(encoding=3, mime="image/jpeg", type=3, desc="Cover", data=b"picture"))
    t.save(path)
    sc = {"track_id": "locold", "youtube_id": "locold", "rel_path": "Old.mp3", "effects": {}, "updated_at": "2026-01-01T00:00:00",
          "metadata": {"title": "New", "artists": ["Anna"], "genres": ["Jazz"], "albums": [], "year": 2015, "delimiter": ";",
                       "custom_tags": [{"key": "Emotion", "value": None}, {"key": "Bpm", "value": 120}]}}
    store.write_sidecar("locold", sc)
    db.upsert_from_sidecar(sc, "locold.json")
    writeback.flush()
    check(store.write_missed_details() == 1, "the file is found")
    writeback.flush()
    now = store.read_sidecar("locold")
    f = ID3(os.path.join(DOWNLOAD_DIR, now["rel_path"]))
    check((str(f["TIT2"]), str(f["TPE1"]), str(f["TDRC"]), str(f["TXXX:Bpm"])) == ("New", "Anna", "2015", "120"), "it has its details")
    check(f.getall("APIC")[0].data == b"picture", "its cover stays")
    check("file_pending" not in now and store.write_missed_details() == 0, "once only")

    file = os.path.join(DOWNLOAD_DIR, now["rel_path"])
    with open(file, "rb") as fh:
        before = fh.read()
    render.normalize_cover = lambda raw: 1 / 0  # any failure while the tags are written
    try:
        render.reprocess_from_original(file, file, source_url="", effects={}, user_metadata={"title": "A", "source_cover": b"x"})
        check(False, "tags that cannot be written stop the rebuild")
    except render.TagsNotWritten:
        check(True, "tags that cannot be written stop the rebuild")
    with open(file, "rb") as fh:
        check(fh.read() == before, "the file is as it was")
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print(f"{len(FAILED)} failed" if FAILED else "all good")
sys.exit(1 if FAILED else 0)
