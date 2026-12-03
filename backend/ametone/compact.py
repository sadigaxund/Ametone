"""
Compact copies: an Opus 160 kbps WebM of every library track, kept on the cache SSD.

About a sixth of a lossless file's size, they make streaming on mobile data and offline storage on a phone cheap,
and they are read from the SSD, so the HDD stays asleep. They are disposable: named by track and version
(`<track_id>__<hash of updated_at>.webm`), rebuilt from the library file whenever one is missing, and swept
when their track is deleted or re-saved. One background thread makes them, one at a time, at low priority.
"""
import hashlib
import logging
import os
import shutil
import subprocess
import threading
import time
from typing import Callable, Optional

log = logging.getLogger("ametone.compact")

BITRATE = "160k"
MIME = "audio/webm"
SCAN_EVERY_S = 600

_dir: Optional[str] = None
_items: Callable[[], list] = list
_abs: Callable[[str], str] = str
_wake = threading.Event()
_lock = threading.Lock()
_available: Optional[bool] = None
_busy: Optional[str] = None


def available() -> bool:
    """ffmpeg with libopus is on PATH (checked once)."""
    global _available
    if _available is None:
        exe = shutil.which("ffmpeg")
        try:
            out = subprocess.run([exe, "-hide_banner", "-encoders"], capture_output=True, text=True, timeout=20).stdout if exe else ""
        except Exception:
            out = ""
        _available = "libopus" in out
        if not _available:
            log.warning("Compact copies off: ffmpeg with libopus not found.")
    return _available


def version(it: dict) -> Optional[str]:
    """The version of a track's audio: `audio_at` when only its metadata changed since, else `updated_at`."""
    return it.get("audio_at") or it.get("updated_at")


def _name(track_id: str, updated_at: Optional[str]) -> str:
    return f"{track_id}__{hashlib.sha1((updated_at or '').encode()).hexdigest()[:10]}.webm"


def ready(track_id: str, updated_at: Optional[str]) -> Optional[str]:
    """Path of this version's compact copy, or None (then `kick()` so it gets made soon)."""
    if not _dir or not track_id:
        return None
    path = os.path.join(_dir, _name(track_id, updated_at))
    return path if os.path.exists(path) else None


def kick() -> None:
    """A track was saved or changed: look for missing copies now instead of at the next scan."""
    _wake.set()


def status() -> dict:
    """Bytes on disk, copies made, and how many playable tracks there are."""
    used = count = 0
    if _dir and os.path.isdir(_dir):
        for f in os.listdir(_dir):
            if f.endswith(".webm"):
                try:
                    used += os.path.getsize(os.path.join(_dir, f))
                    count += 1
                except OSError:
                    pass
    total = sum(1 for it in _playable())
    return {"used": used, "tracks": count, "total": total, "available": bool(_dir) and available()}


def _playable() -> list:
    try:
        return [it for it in _items() if it.get("rel_path") and not it.get("unresolved") and it.get("track_id")]
    except Exception:
        return []


def _make(src: str, dest: str) -> bool:
    tmp = dest + ".part"
    cmd = [shutil.which("ffmpeg") or "ffmpeg", "-nostdin", "-v", "error", "-y", "-i", src, "-map", "0:a:0",
           "-c:a", "libopus", "-b:a", BITRATE, "-vbr", "on", "-f", "webm", tmp]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=3600,
                           preexec_fn=(lambda: os.nice(10)) if hasattr(os, "nice") else None)
        if r.returncode != 0 or not os.path.exists(tmp) or os.path.getsize(tmp) == 0:
            log.warning("compact copy failed for %s: %s", os.path.basename(src), (r.stderr or "").strip()[-300:])
            return False
        os.replace(tmp, dest)
        return True
    except Exception as e:
        log.warning("compact copy failed for %s: %s", os.path.basename(src), e)
        return False
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass


def run_once() -> int:
    """Make every missing copy, then sweep the ones no track uses. Returns how many were made."""
    global _busy
    if not _dir or not available():
        return 0
    with _lock:
        items = _playable()
        wanted = {_name(it["track_id"], version(it)): it for it in items}
        made = 0
        for name, it in wanted.items():
            dest = os.path.join(_dir, name)
            if os.path.exists(dest):
                continue
            src = _abs(it["rel_path"])
            if not os.path.exists(src):
                continue
            _busy = name
            if _make(src, dest):
                made += 1
            _busy = None
        for f in os.listdir(_dir):
            if f not in wanted and not f.endswith(".part"):
                try:
                    os.remove(os.path.join(_dir, f))
                except OSError:
                    pass
        if made:
            log.info("Compact copies: made %d.", made)
        return made


def _loop() -> None:
    while True:
        try:
            run_once()
        except Exception as e:
            log.warning("compact copies: %s", e)
        _wake.wait(SCAN_EVERY_S)
        _wake.clear()
        time.sleep(2)  # let a burst of saves settle


def start(cache_root: str, items: Callable[[], list], abs_path: Callable[[str], str]) -> None:
    """Begin making copies in the background (library mode only)."""
    global _dir, _items, _abs
    _dir = os.path.join(cache_root, "compact")
    os.makedirs(_dir, exist_ok=True)
    _items, _abs = items, abs_path
    threading.Thread(target=_loop, daemon=True, name="compact").start()
