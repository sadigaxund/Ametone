"""One queued link into the library (or, on a server without a library, into a file the app takes): its details as the
editor would fill them, no effects."""
import asyncio

from fastapi import BackgroundTasks, HTTPException

NOT_FOUND = "None of your sources has this song."


class NotFound(RuntimeError):
    """No source has the item's audio: not tried again by itself."""


class Failed(RuntimeError):
    """A failure in our own words, tried again a few times."""


def _details(info: dict, sep: str) -> dict:
    artists = [str(a).strip() for a in info.get("artists") or [] if str(a).strip()] or \
        [a for a in [str(info.get("author") or "").strip()] if a]
    date = str(info.get("upload_date") or "")
    out = {"meta_title": str(info.get("title") or "").strip() or None, "meta_artist": sep.join(artists) or None,
           "meta_album": str(info.get("album") or "").strip() or None, "meta_year": date[:4] if date[:4].isdigit() else None}
    track = info.get("track")
    out["metadata_json"] = '{"custom_tags": [{"key": "Track", "value": "%d"}]}' % int(track) if str(track or "").isdigit() else None
    return out


def import_one(it: dict, progress=lambda p: None) -> dict:
    """`progress` hears 0-100: the download up to 90, then the save."""
    from . import accounts, settings, sources
    from .config import BROWSER_DOWNLOAD_MODE, CACHE_DIR
    from .routes.download import save_audio, save_peek
    token = accounts.set_current(it["owner"] or None)
    try:
        try:
            info = sources.info(it["url"])
        except Exception as e:
            raise Failed(sources.friendly_error(e) or "Could not open this link.") from e
        try:
            sources.fetch_to_cache(it["url"], CACHE_DIR, lambda p: progress(min(100, max(0, p or 0)) * 0.9))
        except Exception as e:
            if getattr(e, "not_found", False):
                raise NotFound(NOT_FOUND) from e
            raise Failed(sources.friendly_error(e) or "Could not get this track from its source.") from e
        sep = settings.tag_separator()
        d = _details(info, sep)
        if not BROWSER_DOWNLOAD_MODE:
            peek = save_peek(url=it["url"], source_id=None, start_time=None, end_time=None, custom_filename=None,
                             meta_title=d["meta_title"], meta_artist=d["meta_artist"], meta_album=d["meta_album"],
                             meta_composer=None, meta_subtitle=None, delimiter=sep, item_duration=info.get("duration"),
                             metadata_json=d["metadata_json"])
            if peek.get("exists"):
                return {"state": "already", "reason": ""}
        tasks = BackgroundTasks()
        try:
            res = save_audio(
                tasks, url=it["url"], source_id=None, output_format="auto", custom_filename=None, start_time=None,
                end_time=None, trim_silence=True, silence_thresh=-40.0, eq_preset=None, mbc_preset=None, normalize=False,
                normalize_i=-16.0, enhance_mode=None, enhance_intensity=1.5, original=False, fx=None, session_id=None,
                meta_title=d["meta_title"], meta_artist=d["meta_artist"], meta_album=d["meta_album"], meta_genre=None,
                meta_year=d["meta_year"], meta_composer=None, meta_subtitle=None, delimiter=sep,
                later=bool(it["later"]) and not BROWSER_DOWNLOAD_MODE, metadata_json=d["metadata_json"])
        except HTTPException as e:
            raise Failed(str(e.detail)) from e
        try:
            asyncio.run(tasks())
        except Exception:
            pass  # the artist picture is best-effort
        if res.get("browser_download"):
            import os
            path = res["download_path"]
            return {"state": "ready", "file": path, "dir": os.path.dirname(path), "filename": res.get("filename"), "reason": ""}
        return {"state": "done", "reason": ""}
    finally:
        accounts.reset(token)
