"""Download sessions: progress state, friendly yt-dlp errors, source resolution and pre-caching."""
import re
from fastapi import HTTPException
from typing import Dict, Optional
from . import remote
from .downloader import validate_youtube_url
from .config import CACHE_DIR, ensure_cache_dirs, log


# Store progress in-memory (simple session-based)
# In a production app, use Redis or similar
#   download_progress: keyed by session_id, tracks the /save job (cache + process phases)
#   cache_progress:    keyed by video_id, tracks background pre-caching from /search
download_progress: Dict[str, dict] = {}


cache_progress: Dict[str, dict] = {}


_ANSI = re.compile(r"\x1b\[[0-9;]*m|\[[0-9;]*m")


_YTDLP_PREFIX = re.compile(r"^(?:Failed to extract video info:\s*)?(?:ERROR:\s*)?(?:\[[\w:]+\]\s*)?(?:[\w-]{11}:\s*)?")


# (pattern in yt-dlp's message, what the user is told). First match wins.
_YT_REASONS = [
    ("confirm your age", "This video is age-restricted: YouTube only plays it to signed-in accounts, so Youtify can't fetch it."),
    ("not a bot", "YouTube is asking this server to sign in to prove it isn't a bot. Try again later."),
    ("private video", "This video is private."),
    ("members-only", "This video is for channel members only."),
    ("join this channel", "This video is for channel members only."),
    ("in your country", "This video is blocked in the server's country."),
    ("premieres in", "This video hasn't premiered yet."),
    ("live event will begin", "This live stream hasn't started yet."),
    ("video unavailable", "This video is unavailable (removed, or blocked by its owner)."),
    ("requested format is not available", "YouTube offers no audio format for this video."),
    ("unable to download webpage", "Couldn't reach YouTube. Check the server's internet connection."),
    ("timed out", "YouTube took too long to answer. Try again."),
]


def friendly_download_error(e) -> str:
    """A yt-dlp/YouTube failure as one plain sentence: known reasons are translated, anything else is shown
    without terminal colour codes and yt-dlp's `ERROR: [youtube] <id>:` prefix, and cut at the first sentence
    that points to command-line flags."""
    if isinstance(e, remote.UploadError):
        return str(e)
    msg = _ANSI.sub("", str(e)).strip()
    low = msg.lower()
    if "403" in msg and "forbidden" in low:
        return "YouTube refused the download (HTTP 403). yt-dlp may be outdated."
    for needle, text in _YT_REASONS:
        if needle in low:
            return text
    msg = _YTDLP_PREFIX.sub("", msg)
    msg = re.split(r"\s+(?:Use|See|Please report)\s+--?|\s+Use --", msg)[0].strip()
    return msg[:300] or "Something went wrong talking to YouTube."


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
    (source_id set) returns the cached file path; for a YouTube url returns
    (video_id, None) and the caller downloads as usual.
    """
    from .downloader import find_cache_file
    if source_id:
        path = find_cache_file(CACHE_DIR, source_id)
        if not path:
            raise HTTPException(status_code=404, detail="Uploaded source not found (cache may have been cleared — re-upload).")
        return source_id, path
    if not url:
        raise HTTPException(status_code=400, detail="Provide a YouTube url or a source_id.")
    return validate_youtube_url(url), None


def precache_with_progress(url: str):
    """
    Background task launched by /search: downloads bestaudio into the cache
    while recording real-time progress in cache_progress[video_id], so the UI
    can show a live caching bar instead of a binary 'cached / not cached'.
    """
    from .downloader import download_to_cache
    ensure_cache_dirs()
    try:
        video_id = validate_youtube_url(url)
    except Exception:
        return
    cache_progress[video_id] = {"status": "caching", "progress": 0.0}

    def cb(pct):
        cache_progress[video_id] = {
            "status": "done" if pct >= 100 else "caching",
            "progress": round(pct, 1),
        }

    try:
        download_to_cache(url, CACHE_DIR, progress_cb=cb)
        cache_progress[video_id] = {"status": "done", "progress": 100.0}
    except Exception as e:
        cache_progress[video_id] = {"status": "error", "progress": 0.0,
                                    "message": friendly_download_error(e)}


ALLOWED_UPLOAD_EXTS = {"mp3", "flac", "wav", "m4a", "aac", "ogg", "oga",
                       "opus", "aiff", "aif", "alac", "wma", "mp4"}
