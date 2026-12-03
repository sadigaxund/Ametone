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
"""
from __future__ import annotations

import json
import logging
import os
import threading
import time
from typing import Callable, Optional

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
                _pending[path] = {"text": e["text"], "mode": e.get("mode"), "at": now}
            for key in doc.get("jobs") or []:
                _jobs[key] = now
        if _pending or _jobs:
            log.info("Library writes from the last run: %d files, %d file updates waiting", len(_pending), len(_jobs))
    except (OSError, ValueError, KeyError, TypeError):
        pass
    if not _started:
        _started = True
        threading.Thread(target=_loop, daemon=True, name="writeback").start()


def set_job_runner(fn: Callable[[str], None]) -> None:
    global _job_runner
    _job_runner = fn


def _deferred(path: str) -> bool:
    return bool(_root) and os.path.abspath(path).startswith(_root) and delay_s() > 0


def _write_now(path: str, text: str, mode: Optional[int]) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, mode or 0o644)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(text)
    os.replace(tmp, path)


def _save_journal() -> None:
    if not _journal:
        return
    with _lock:
        doc = {"files": {p: {"text": e["text"], "mode": e["mode"]} for p, e in _pending.items()}, "jobs": list(_jobs)}
    if not doc["files"] and not doc["jobs"]:
        try:
            os.remove(_journal)
        except OSError:
            pass
        return
    _write_now(_journal, json.dumps(doc, ensure_ascii=False), 0o600)


def write_text(path: str, text: str, mode: Optional[int] = None) -> None:
    """Write a library file now, or soon (batched)."""
    if not _deferred(path):
        with _lock:
            _pending.pop(path, None)
        _write_now(path, text, mode)
        return
    with _lock:
        old = _pending.get(path)
        _pending[path] = {"text": text, "mode": mode, "at": old["at"] if old else time.monotonic()}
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
    if e is not None:
        return e["text"]
    try:
        with open(path, encoding="utf-8") as fh:
            return fh.read()
    except FileNotFoundError:
        return None


def exists(path: str) -> bool:
    with _lock:
        if path in _pending:
            return True
    return os.path.exists(path)


def remove(path: str) -> None:
    """Delete a library file (and any waiting write of it)."""
    with _lock:
        _pending.pop(path, None)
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
                _write_now(path, e["text"], e["mode"])
            except OSError as err:
                log.warning("Could not write %s: %s", path, err)
                continue
            with _lock:
                if _pending.get(path) is e:  # unless it changed again meanwhile
                    _pending.pop(path, None)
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
