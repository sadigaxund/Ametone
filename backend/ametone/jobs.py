"""Download sessions: progress state, friendly source errors, source resolution and pre-caching."""
import re
from fastapi import HTTPException
from typing import Dict, Optional
from . import remote
from . import sources
from .config import CACHE_DIR, ensure_cache_dirs, log


# Store progress in-memory (simple session-based)
# In a production app, use Redis or similar
#   download_progress: keyed by session_id, tracks the /save job (cache + process phases)
#   cache_progress:    keyed by video_id, tracks background pre-caching from /search
download_progress: Dict[str, dict] = {}


cache_progress: Dict[str, dict] = {}


_ANSI = re.compile(r"\x1b\[[0-9;]*m|\[[0-9;]*m")


_STAGE_TEXT = {
    "info": "Could not open this link",
    "search": "The search did not work",
    "fetch": "Could not get this track from its source",
    "save": "Saving failed",
}


def friendly_download_error(e, stage: str = "fetch") -> str:
    """A failure as one fixed sentence chosen by the stage that failed (docs/plan.md 32: a toast never shows raw error
    text, and a source plugin's wording is not passed on). The real text goes to the log."""
    if isinstance(e, remote.UploadError):
        return str(e)  # worded by remote.py, fixed sentences
    log.warning("%s failed: %s", stage, _ANSI.sub("", str(e)).strip()[:500], exc_info=True)
    return _STAGE_TEXT.get(stage, _STAGE_TEXT["fetch"])


def cleanup_session(session_id: str):
    """Cleanup session progress but KEEP the file"""
    try:
        if session_id in download_progress:
            del download_progress[session_id]
    except Exception as e:
        log.warning("Error cleaning up session %s: %s", session_id, e)


# Memoize silence analysis per (video_id, threshold) so toggling Trim Silence
# or nudging the threshold doesn't re-run an ffmpeg scan every time.
silence_cache: Dict[str, dict] = {}


def resolve_source(url: Optional[str], source_id: Optional[str]):
    """
    Resolve an input to (video_id, source_path). For an upload/cached source
    (source_id set) returns the cached file path; for a link returns
    (item id, None) and the caller fetches it through its source plugin.
    """
    from .render import find_cache_file
    if source_id:
        if not sources.valid_id(source_id):  # it names cache files (a glob) and, saved, the track's files
            raise HTTPException(status_code=400, detail="Not a source id.")
        path = find_cache_file(CACHE_DIR, source_id)
        if not path:
            raise HTTPException(status_code=404, detail="Uploaded file not found. Upload it again.")
        return source_id, path
    if not url:
        raise HTTPException(status_code=400, detail="Provide a link or a source_id.")
    try:
        return sources.item_id(url), None
    except ValueError:
        raise HTTPException(status_code=400, detail="This link is not one a source can open.")


def precache_with_progress(url: str):
    """
    Background task launched by /search: fetches the audio into the cache
    while recording real-time progress in cache_progress[video_id], so the UI
    can show a live caching bar instead of a binary 'cached / not cached'.
    """
    ensure_cache_dirs()
    try:
        video_id = sources.item_id(url)
    except Exception:
        return
    cache_progress[video_id] = {"status": "caching", "progress": 0.0}

    def cb(pct):
        cache_progress[video_id] = {
            "status": "done" if pct >= 100 else "caching",
            "progress": round(pct, 1),
        }

    try:
        sources.fetch_to_cache(url, CACHE_DIR, progress_cb=cb)
        cache_progress[video_id] = {"status": "done", "progress": 100.0}
    except Exception as e:
        cache_progress[video_id] = {"status": "error", "progress": 0.0,
                                    "message": friendly_download_error(e)}


ALLOWED_UPLOAD_EXTS = {"mp3", "flac", "wav", "m4a", "aac", "ogg", "oga",
                       "opus", "aiff", "aif", "alac", "wma", "mp4"}
