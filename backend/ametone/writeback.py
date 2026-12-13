"""Batched library writes: small edits wait on the cache SSD so the music disk is not woken for each one.

Every JSON file Ametone keeps next to the library (track sidecars, playlists, Browse cover index, stats, share
links, accounts, effect presets) is written through here. A write goes to memory and to a journal on the cache SSD
(`<cache>/writeback/journal.json`, so nothing is lost if the server stops), and reaches the library disk in one
batch when any of these happens:

- `library_write_batch` files are waiting (default 50),
- the oldest has waited `library_write_delay` minutes (default 15; 0 writes at once, as before),
- the library disk is awake anyway (a track was just read from it: `disk_awake()`),
- the server stops, or something is about to read the folder directly (`flush()`: rebuilds, discovery).

Reads go through `read_text` so a waiting write is seen at once. Renaming and re-tagging audio files after a
metadata edit wait the same way (`defer_job`), run by the flush before the JSON files.

A file that exists but cannot be read is never written over (docs/plan.md, 2026-12-12: a stats file was, and a year of
listening went): `read_json` puts it aside under another name first, and says so in the log.
"""
from __future__ import annotations

import json
import logging
import os
import threading
import time
from typing import Callable, Optional

from . import folder

log = logging.getLogger("ametone.writeback")

_lock = threading.RLock()
_flush_lock = threading.Lock()
_pending: dict[str, dict] = {}      # path -> {"text", "mode", "at"}
_jobs: dict[str, float] = {}        # job key -> first queued (monotonic)
_job_runner: Optional[Callable[[str], None]] = None
_journal: Optional[str] = None
_root: Optional[str] = None         # only paths under this are deferred
_wake = threading.Event()
_started = False
_awake_timer: Optional[threading.Timer] = None
AWAKE_DELAY_S = 5.0


def _setting(name: str, default: float) -> float:
    try:
        from . import settings
        return float(settings.get_number(name))
    except Exception:
        return default


def delay_s() -> float:
    return max(0.0, _setting("library_write_delay", 15)) * 60


def batch() -> int:
    return max(1, int(_setting("library_write_batch", 50)))


def configure(library_dir: Optional[str], cache_root: str, job_runner: Optional[Callable[[str], None]] = None) -> None:
    """Set the library folder and the journal; replay what an earlier run left waiting."""
    global _journal, _root, _job_runner, _started
    _root = os.path.abspath(library_dir) + os.sep if library_dir else None
    _journal = os.path.join(cache_root, "writeback", "journal.json")
    if job_runner:
        _job_runner = job_runner
    try:
        with open(_journal, encoding="utf-8") as fh:
            doc = json.load(fh)
        now = time.monotonic()
        with _lock:
            for path, e in (doc.get("files") or {}).items():
                if e.get("shadow") and os.path.exists(e["shadow"]):
                    _pending[path] = {"shadow": e["shadow"], "mode": e.get("mode"), "at": now, "wall": e.get("wall") or time.time()}
                elif "text" in e:
                    if _newer_on_disk(path, e.get("wall")):
                        log.warning("%s changed after this write was left waiting: the file is kept.", path)
                        continue
                    _pending[path] = {"text": e["text"], "mode": e.get("mode"), "at": now, "wall": e.get("wall")}
            for key in doc.get("jobs") or []:
                _jobs[key] = now
        if _pending or _jobs:
            log.info("Library writes from the last run: %d files, %d file updates waiting", len(_pending), len(_jobs))
    except (OSError, ValueError, KeyError, TypeError):
        pass
    if not _started:
        _started = True
        threading.Thread(target=_loop, daemon=True, name="writeback").start()


def _newer_on_disk(path: str, wall: Optional[float]) -> bool:
    """Was the file written after a waiting write of `wall`? (Then that write is old: a cache folder put back or
    shared, or a stop between writing the file and the journal.)"""
    try:
        return wall is not None and os.path.getmtime(path) > wall + 2
    except OSError:
        return False


def set_job_runner(fn: Callable[[str], None]) -> None:
    global _job_runner
    _job_runner = fn


def _deferred(path: str) -> bool:
    if not _root or not os.path.abspath(path).startswith(_root):
        return False
    # Its folder is not there: a new one, or the whole music folder just went? Nothing is made in an absent drive's place.
    return delay_s() > 0 or folder.away(look=not os.path.isdir(os.path.dirname(path)))


def _gone(path: str) -> None:
    """A library file is not there: none at all, or is the whole music folder away? Then nobody may go on as if the
    file were empty (folder.py)."""
    if _root and os.path.abspath(path).startswith(_root) and folder.away():
        raise folder.FolderAway()


def _to_disk(fh) -> None:
    """The bytes reach the disk before the file takes its name: a power cut leaves the old file or the new one whole."""
    fh.flush()
    try:
        os.fsync(fh.fileno())
    except OSError:
        pass  # a network share may not offer it


def _write_now(path: str, text, mode: Optional[int]) -> None:
    """Write a file whole (via a temporary name). `text` is str, or bytes for a picture."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, mode or 0o644)
    if isinstance(text, bytes):
        with os.fdopen(fd, "wb") as fh:
            fh.write(text)
            _to_disk(fh)
    else:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(text)
            _to_disk(fh)
    os.replace(tmp, path)


def _shadow_dir() -> str:
    return os.path.join(os.path.dirname(_journal), "files") if _journal else ""


def _drop_shadow(e: Optional[dict]) -> None:
    if e and e.get("shadow"):
        try:
            os.remove(e["shadow"])
        except OSError:
            pass


def write_bytes(path: str, data: bytes, mode: Optional[int] = None) -> None:
    """A binary library file (a picture), batched like the JSON files: until it is written, it waits as a file in the
    cache (`path()` names it), so serving it never wakes the music disk either."""
    if not _deferred(path) or not _journal:
        with _lock:
            _drop_shadow(_pending.pop(path, None))
        _write_now(path, data, mode)
        return
    import hashlib
    shadow = os.path.join(_shadow_dir(), hashlib.sha256(path.encode()).hexdigest() + os.path.splitext(path)[1])
    _write_now(shadow, data, 0o600)
    with _lock:
        old = _pending.get(path)
        _pending[path] = {"shadow": shadow, "mode": mode, "at": old["at"] if old else time.monotonic(), "wall": time.time()}
        full = len(_pending) + len(_jobs) >= batch()
    _save_journal()
    if full:
        _wake.set()


def path(p: str) -> str:
    """Where a library file can be read now: its waiting copy in the cache, else the file itself."""
    with _lock:
        e = _pending.get(p)
    return e["shadow"] if e and e.get("shadow") else p


def mtime(p: str) -> float:
    """When a library file last changed (a waiting write counts). OSError when it does not exist."""
    with _lock:
        e = _pending.get(p)
    if e is not None:
        return e.get("wall") or time.time()
    return os.path.getmtime(p)


def move(src: str, dest: str) -> None:
    """Rename a library file (a waiting write moves along)."""
    with _lock:
        e = _pending.pop(src, None)
    if e is not None:
        with _lock:
            _pending[dest] = e
        _save_journal()
    if os.path.exists(src):
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        os.replace(src, dest)


def _save_journal() -> None:
    if not _journal:
        return
    with _lock:
        doc = {"files": {p: ({"shadow": e["shadow"], "mode": e["mode"], "wall": e.get("wall")} if e.get("shadow") else {"text": e["text"], "mode": e["mode"], "wall": e.get("wall")})
                         for p, e in _pending.items()}, "jobs": list(_jobs)}
    if not doc["files"] and not doc["jobs"]:
        try:
            os.remove(_journal)
        except OSError:
            pass
        return
    _write_now(_journal, json.dumps(doc, ensure_ascii=False), 0o600)


def write_text(path: str, text: str, mode: Optional[int] = None) -> None:
    """Write a library file now, or soon (batched)."""
    if path in _blocked:
        return  # an unreadable file that could not be put aside (set_aside): it stays as it is
    if not _deferred(path):
        with _lock:
            _pending.pop(path, None)
        _write_now(path, text, mode)
        return
    with _lock:
        old = _pending.get(path)
        _pending[path] = {"text": text, "mode": mode, "at": old["at"] if old else time.monotonic(), "wall": time.time()}
        full = len(_pending) + len(_jobs) >= batch()
    _save_journal()
    if full:
        _wake.set()


def write_json(path: str, data, *, indent: Optional[int] = 2, mode: Optional[int] = None, compact: bool = False) -> None:
    text = json.dumps(data, separators=(",", ":")) if compact else json.dumps(data, indent=indent, ensure_ascii=False)
    write_text(path, text, mode)


def read_text(path: str) -> Optional[str]:
    """The file as it will be: a waiting write, else the disk. None when neither exists."""
    with _lock:
        e = _pending.get(path)
    if e is not None and "text" in e:
        return e["text"]
    if e is not None:
        path = e["shadow"]
    try:
        with open(path, encoding="utf-8") as fh:
            return fh.read()
    except FileNotFoundError:
        _gone(path)
        return None


_blocked: set = set()


def set_aside(path: str, why) -> Optional[str]:
    """Keep a file that cannot be read: it gets another name beside its own, so what is written next never replaces
    it. Returns that name. When it cannot even be renamed, nothing is written to `path` until the next start (None)."""
    stem, ext = os.path.splitext(path)
    to = f"{stem}.unreadable-{time.strftime('%Y%m%d-%H%M%S')}{ext}"
    with _lock:
        _pending.pop(path, None)
    _save_journal()
    try:
        os.rename(path, to)
    except FileNotFoundError:
        return None
    except OSError as e:
        _blocked.add(path)
        log.error("%s cannot be read (%s) nor put aside (%s): it is left alone, and changes to it are not saved until "
                  "that is fixed and the server starts again.", path, why, e)
        return None
    log.error("%s cannot be read (%s): it is kept as %s and a new one is started.", path, why, os.path.basename(to))
    return os.path.basename(to)


def read_json(path: Optional[str], valid: Callable[[object], bool] = lambda d: isinstance(d, dict)):
    """A library JSON file, or None when there is none. One that cannot be read, is damaged or is not what `valid`
    expects is put aside first (`set_aside`), then None: nobody's next save may replace it."""
    if not path:
        return None
    try:
        text = read_text(path)
        if text is None:
            return None
        data = json.loads(text)
        if not valid(data):
            raise ValueError("not the expected content")
        return data
    except folder.FolderAway:
        raise
    except (OSError, ValueError) as e:
        if folder.away():
            raise folder.FolderAway() from e
        if path not in _blocked:
            set_aside(path, e)
        return None


def exists(path: str) -> bool:
    with _lock:
        if path in _pending:
            return True
    there = os.path.exists(path)
    if not there:
        _gone(path)
    return there


def remove(path: str) -> None:
    """Delete a library file (and any waiting write of it)."""
    if not os.path.exists(path):
        _gone(path)
    with _lock:
        _drop_shadow(_pending.pop(path, None))
    _save_journal()
    try:
        os.remove(path)
    except FileNotFoundError:
        pass


def defer_job(key: str) -> None:
    """Queue a file update (rename and re-tag one track: `key` is its track id) for the next flush."""
    with _lock:
        _jobs.setdefault(key, time.monotonic())
        full = len(_pending) + len(_jobs) >= batch() or delay_s() <= 0
    _save_journal()
    if full:
        _wake.set()


def waiting() -> dict:
    with _lock:
        ages = [e["at"] for e in _pending.values()] + list(_jobs.values())
        return {"files": len(_pending), "file_updates": len(_jobs),
                "oldest_s": round(time.monotonic() - min(ages)) if ages else 0,
                "delay_s": delay_s(), "batch": batch()}


def disk_awake() -> None:
    """The library disk just served something: a good moment to write what is waiting."""
    global _awake_timer
    with _lock:
        if not (_pending or _jobs) or _awake_timer is not None:
            return
        # A few seconds later: the request that woke the disk opens its file first (a rename after that is safe).
        _awake_timer = threading.Timer(AWAKE_DELAY_S, _awake_fire)
        _awake_timer.daemon = True
        _awake_timer.start()


def _awake_fire() -> None:
    global _awake_timer
    with _lock:
        _awake_timer = None
    _wake.set()


def flush() -> int:
    """Write everything waiting now: file updates first (they may rename), then the JSON files. Returns the count."""
    with _flush_lock:
        if folder.away():
            return 0  # all of it waits, in the journal too, until the music folder is back
        with _lock:
            jobs = list(_jobs) if _job_runner else []  # no runner yet: they wait
        done = 0
        for key in jobs:
            try:
                _job_runner(key)
            except Exception as e:  # one bad file must not hold back the rest
                log.warning("Library file update for %s failed: %s", key, e)
            with _lock:
                _jobs.pop(key, None)
            done += 1
        with _lock:
            files = dict(_pending)
        for path, e in files.items():
            try:
                if e.get("shadow"):
                    with open(e["shadow"], "rb") as fh:
                        _write_now(path, fh.read(), e["mode"])
                else:
                    _write_now(path, e["text"], e["mode"])
            except OSError as err:
                log.warning("Could not write %s: %s", path, err)
                continue
            with _lock:
                if _pending.get(path) is e:  # unless it changed again meanwhile
                    _pending.pop(path, None)
                    _drop_shadow(e)
            done += 1
        _save_journal()
        if done:
            log.info("Wrote %d waiting library changes", done)
        return done


def _loop() -> None:
    while True:
        _wake.wait(timeout=30)
        woke = _wake.is_set()
        _wake.clear()
        with _lock:
            ages = [e["at"] for e in _pending.values()] + list(_jobs.values())
        if not ages:
            continue
        if woke or time.monotonic() - min(ages) >= delay_s() or len(ages) >= batch():
            try:
                flush()
            except Exception as e:
                log.warning("Library write batch failed: %s", e)
