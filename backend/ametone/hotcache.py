"""The SSD hot tier (copies of the most-listened tracks), the device cache plan, and the working-cache cleanup."""
import datetime
import os
import shutil
import urllib.parse
from typing import Optional
from . import folder, preview_chunks
from .config import BROWSER_DOWNLOAD_MODE, CACHE_DIR, HOT_DIR, HOT_LOCK, db, ensure_cache_dirs, hot_cache_bytes, log
from .store import _abs, heal_db_if_needed


def compute_cache_plan(budget: Optional[int] = None) -> list:
    """
    Which tracks deserve a cached copy: favorites first, then most played,
    then most recently played, greedy-filled into the byte budget. One policy
    shared by the SSD hot tier and the client cache-plan endpoint.
    """
    if BROWSER_DOWNLOAD_MODE:
        return []
    items = [it for it in db.get_library()
             if it.get("rel_path") and not it.get("unresolved")]
    # Chained stable sorts: last tiebreak applied first.
    items.sort(key=lambda it: it.get("last_played") or "", reverse=True)
    items.sort(key=lambda it: it.get("play_count") or 0, reverse=True)
    items.sort(key=lambda it: 0 if it.get("favorite") else 1)
    plan, used = [], 0
    budget = hot_cache_bytes() if budget is None else budget
    for it in items:
        try:
            size = os.path.getsize(_abs(it["rel_path"]))
        except OSError:
            continue
        if used + size > budget:
            continue   # too big for what's left; smaller tracks may still fit
        plan.append({"id": it["id"], "track_id": it["track_id"],
                     "rel_path": it["rel_path"], "size": size,
                     "updated_at": it.get("updated_at")})
        used += size
    return plan


def refresh_hot_cache() -> dict:
    """Sync the SSD hot tier to the current plan: copy new/stale, evict dropped."""
    if BROWSER_DOWNLOAD_MODE or folder.away():  # away: the copies there are stay
        return {"tracks": 0, "used": 0, "budget": hot_cache_bytes()}
    ensure_cache_dirs()
    plan = compute_cache_plan()
    want = {}
    for p in plan:
        src = _abs(p["rel_path"])
        want[p["track_id"] + os.path.splitext(src)[1]] = src
    used = count = 0
    with HOT_LOCK:
        for fname in os.listdir(HOT_DIR):
            if fname not in want:
                try:
                    os.remove(os.path.join(HOT_DIR, fname))
                except OSError:
                    pass
        for fname, src in want.items():
            dst = os.path.join(HOT_DIR, fname)
            try:
                s = os.stat(src)
                # copyfile (not copy2) so the hot copy gets a fresh mtime and
                # age-based cleaners sharing the volume don't see it as stale.
                # Stale = missing, size differs, or source modified after the copy.
                if (not os.path.exists(dst) or os.path.getsize(dst) != s.st_size
                        or s.st_mtime > os.path.getmtime(dst)):
                    tmp = dst + ".tmp"
                    shutil.copyfile(src, tmp)
                    os.replace(tmp, dst)
                used += s.st_size
                count += 1
            except OSError as e:
                log.warning("hot cache: failed to sync %s: %s", fname, e)
    return {"tracks": count, "used": used, "budget": hot_cache_bytes()}


def _hot_cache_loop():
    """Background refresh so the hot set follows listening habits."""
    import time
    last_err = None
    while True:
        time.sleep(1800)
        try:
            heal_db_if_needed()
            refresh_hot_cache()
            if last_err is not None:
                log.info("hot cache refresh recovered")
                last_err = None
        except Exception as e:
            msg = str(e)
            if msg != last_err:
                log.warning("hot cache refresh failed: %s", msg)
                last_err = msg
            else:
                log.debug("hot cache refresh failed again: %s", msg)


def cleanup_cache():
    """
    Removes cached files older than 2 hours to prevent disk bloat.
    Runs periodically as a background task.
    """
    ensure_cache_dirs()
    cutoff = (datetime.datetime.now() - datetime.timedelta(hours=2)).timestamp()
    for f in os.listdir(CACHE_DIR):
        fpath = os.path.join(CACHE_DIR, f)
        # Skip directories: os.remove() on a dir raises and would abort the sweep.
        if not os.path.isfile(fpath):
            continue
        try:
            if os.path.getmtime(fpath) < cutoff:
                os.remove(fpath)
        except OSError as e:
            log.warning("Cache cleanup error on %s: %s", f, e)


def clear_other_video_cache(keep_video_id: str):
    """On a new search, drop the preview chunks of OTHER videos (the current video's stay)."""
    try:
        preview_chunks.clear(keep=keep_video_id)
    except Exception as e:
        log.warning("clear_other_video_cache error: %s", e)


def _js_encode_uri_component(value: str) -> str:
    """Same output as JS encodeURIComponent, so SW prefetch keys equal the URLs the client plays."""
    return urllib.parse.quote(value, safe="!*'()")
