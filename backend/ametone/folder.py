"""Can the music folder be reached? (spec LIB-59: a drive not mounted, a network share that is gone.)

`.ametone/library.json` marks the folder as a library and holds its id; the cache remembers that a library was there.
The folder is away when that marker is gone and the folder is missing, unreadable or empty, which is what an unmounted
drive looks like (Docker and systems leave an empty folder in its place). A folder with music but no marker is a library
that lost its `.ametone` folder, or a new one, not an absent drive.

While it is away nothing may take a file that is not there for an empty one: the next save would replace the real file
once the drive is back. So reads of missing files raise `FolderAway` (writeback.py), writes wait, and the server takes
no changes (app.py). Away already at the start, the server does nothing but wait (`at_start`), and starts over when the
folder is there.

No drive is woken for this: the marker is looked at only when something is missing, changed or asked for.
"""
import errno
import json
import os
import secrets
import threading
import time
from typing import Callable, Optional

SAYS = "The music folder can't be reached."
_dir: Optional[str] = None
_cache: Optional[str] = None
_away = False
_id = ""
_changed: list = []  # called with True when it goes, False when it is back
_lock = threading.Lock()
at_start = False


class FolderAway(OSError):
    def __init__(self):
        super().__init__(errno.ENODEV, SAYS)


def _marker() -> str:
    return os.path.join(_dir, ".ametone", "library.json")


def _seen_path() -> str:
    return os.path.join(_cache, "library-seen.json")


def _read(path: str) -> dict:
    try:
        with open(path, encoding="utf-8") as fh:
            d = json.load(fh)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def _empty() -> bool:
    """Missing, unreadable, or nothing in it (an `.ametone` without track records was made on the empty mount point)."""
    try:
        names = [n for n in os.listdir(_dir) if n != "lost+found"]
        if names == [".ametone"]:
            meta = os.path.join(_dir, ".ametone", "meta")
            names = os.listdir(meta) if os.path.isdir(meta) else []
        return not names
    except OSError:
        return True


def _look() -> bool:
    if not _dir or not _cache or os.path.exists(_marker()):
        return False
    return _read(_seen_path()).get("dir") == _dir and _empty()


def configure(library_dir: Optional[str], cache_root: str) -> bool:
    """Before anything else touches the folder. True: it is away."""
    global _dir, _cache, _away, at_start
    _dir, _cache = library_dir, cache_root
    _away = at_start = _look()
    return _away


def settle() -> None:
    """The folder is there and ready: mark it, and remember that it was."""
    global _id
    if not _dir or at_start:
        return
    doc = _read(_marker())
    if not doc.get("id"):
        doc["id"] = secrets.token_hex(8)
        _write(_marker(), doc)
    _id = doc["id"]
    if _read(_seen_path()).get("dir") != _dir:
        _write(_seen_path(), {"dir": _dir})


def _write(path: str, doc: dict) -> None:
    try:
        with open(path + ".tmp", "w", encoding="utf-8") as fh:
            json.dump(doc, fh)
        os.replace(path + ".tmp", path)
    except OSError:
        pass  # a read-only folder: it is then never called away


def library_id() -> str:
    """This library's own id, in the hidden tag of its files: an id from another library means nothing here."""
    return _id


def on_change(fn: Callable[[bool], None]) -> None:
    _changed.append(fn)


def away(look: bool = True) -> bool:
    """Is it away now? `look=False`: as last known, without touching the folder."""
    global _away
    if not look or not _dir:
        return _away
    now = _look()
    with _lock:
        flip, _away = now != _away, now
    if flip:
        if now and not at_start:
            threading.Thread(target=_wait, daemon=True, name="folder").start()
        for fn in _changed:
            fn(now)
    return now


def _wait() -> None:
    """Only while it is away: look every few seconds whether it is back."""
    while away():
        time.sleep(5)


def wait_at_start(back: Callable[[], None]) -> None:
    def loop():
        while _look():
            time.sleep(3)
        back()
    threading.Thread(target=loop, daemon=True, name="folder").start()
