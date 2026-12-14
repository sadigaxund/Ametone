"""Many library writes at the same moment: none fails, and the journal holds them all (writeback.py).

Usage: python backend/tests/writeback_race_check.py"""
import json
import os
import sys
import tempfile
import threading

tmp = tempfile.mkdtemp(prefix="ametone-race-")
os.environ.update(SAVE_DIRECTORY=os.path.join(tmp, "music"), CACHE_DIRECTORY=os.path.join(tmp, "cache"), LIBRARY_WRITE_DELAY="15",
                  LIBRARY_WRITE_BATCH="5000", AMETONE_NO_DEFAULT_PLUGINS="1")
os.makedirs(os.environ["SAVE_DIRECTORY"])
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from ametone import writeback  # noqa: E402

writeback.configure(os.path.join(tmp, "music"), os.path.join(tmp, "cache"))
errors = []


def work(n):
    for i in range(40):
        try:
            writeback.write_json(os.path.join(tmp, "music", f"{n}-{i}.json"), {"n": n, "i": i})
        except Exception as e:
            errors.append(repr(e))


threads = [threading.Thread(target=work, args=(n,)) for n in range(8)]
[t.start() for t in threads]
[t.join() for t in threads]
with open(writeback._journal) as fh:
    kept = len(json.load(fh)["files"])
print(f"{'PASS' if not errors else 'FAIL'} no write fails ({len(errors)} did) {errors[:1]}")
print(f"{'PASS' if kept == 320 else 'FAIL'} the journal holds them all ({kept} of 320)", flush=True)
os._exit(0 if not errors and kept == 320 else 1)
