"""Ids of the changes already taken from a device (POST /changes), per account, so one sent twice (its answer was lost)
counts once. The last MAX per account, in `.ametone/taken.json`, written through writeback.py."""
import os
import threading
from typing import Optional

MAX = 5000
_path: Optional[str] = None
_lock = threading.Lock()


def configure(library_dir: Optional[str]) -> None:
    global _path
    _path = os.path.join(library_dir, ".ametone", "taken.json") if library_dir else None


def _read() -> dict:
    from . import writeback
    d = writeback.read_json(_path, lambda x: isinstance(x, dict)) if _path else None
    return d or {}


def known(who: str) -> set:
    with _lock:
        return set(_read().get(who) or [])


def add(who: str, ids: list) -> None:
    from . import writeback
    if not ids or not _path:
        return
    with _lock:
        d = _read()
        d[who] = ((d.get(who) or []) + list(ids))[-MAX:]
        writeback.write_json(_path, d, compact=True)
