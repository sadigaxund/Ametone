"""The Import view: config, link info and search (through source plugins), upload, save (with peek) and browser download."""
import base64
import json
import os
import shutil
import tempfile
import threading
import uuid
from starlette.concurrency import run_in_threadpool
from fastapi import APIRouter, BackgroundTasks, Body, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from typing import Optional
from .. import api, settings, __version__, auth, compact, folder, remote, sources
from ..render import archive_original, render_track, find_cache_file, get_audio_duration
from ..fx_chain import Fx
from ..config import BROWSER_DOWNLOAD_MODE, CACHE_DIR, DOWNLOAD_DIR, ORIGINALS_DIR, ensure_cache_dirs, log, plain_paths, remote_mode
from ..hotcache import cleanup_cache, clear_other_video_cache
from ..jobs import ALLOWED_UPLOAD_EXTS, cache_progress, download_progress, friendly_download_error, precache_with_progress, resolve_source, silence_cache
from .facets import fetch_artist_pfp_task
from ..store import get_unique_path, has_whole, read_sidecar, record_saved_track, resolve_track_id, save_filename_base, split_multi

from ..instance import server_id

router = APIRouter()


@router.get("/config")
async def get_config_endpoint(request: Request):
    """Server configuration: mode, library, Compact, sources, sign-in, and the version (plus the library owner's, in
    remote mode). Signed out on a server with sign-in on: only the version and that sign-in is needed."""
    u = getattr(request.state, "user", None)
    sign_in = {"enabled": auth.enabled(), "user": u and {**{k: u[k] for k in ("id", "name", "role")}, "picture": auth.picture_version(u["id"])}}
    if auth.setup_pending():  # a fresh server: the page shows the first-start setup
        return {"version": __version__, "api": api.API, "features": api.FEATURES, "server_id": server_id(), "auth": {**sign_in, "setup": True}, "browser_download_mode": False, "save_directory": None}
    if sign_in["enabled"] and not u:
        return {"version": __version__, "api": api.API, "features": api.FEATURES, "server_id": server_id(), "auth": sign_in, "browser_download_mode": False, "save_directory": None}
    # The library's folder on the server: for its admins (or anyone, with sign-in off), not every account.
    folder_ok = not sign_in["enabled"] or bool(u and u.get("role") == "admin")
    if remote_mode():
        # Right after start the first look at the owner may still be under way: wait for it, so the page does not
        # take "no Compact" (and the rest) from an empty answer.
        if remote.owner_config() is None and not remote.checked_once():
            await run_in_threadpool(remote.probe)
        owner = remote.owner_config() or {}
        return {"server_id": server_id(), "api": api.API, "features": api.FEATURES, "owner_api": owner.get("api"),
                # The owner's own id and additions: changes made while it is away are kept for that server (SRV-40).
                "owner_id": owner.get("server_id"), "owner_features": owner.get("features"),
                "owner_compat": api.owner_compat(owner.get("api")) if owner else "ok", "browser_download_mode": False, "save_directory": owner.get("save_directory") if folder_ok else None,
                # Where that server is: for the admins here.
                "library": {**remote.status(), **({} if folder_ok else {"server": None, "addresses": []}), **({"away": True} if (owner.get("library") or {}).get("away") else {})}, "compact": bool(owner.get("compact")),
                "version": __version__, "owner_version": owner.get("version"), "sources": sources.describe(), "auth": sign_in,
                "owner_auth": owner.get("auth") or (remote.signed_in_user() and {"enabled": True, "user": remote.signed_in_user()}), "owner_name": (remote.signed_in_user() or {}).get("name"),
                # Share links point at the owner: its Public Address, else the address this backend reaches it at.
                "public_url": owner.get("public_url"), "share_base": remote._active()}
    return {
        "version": __version__,
        "api": api.API,
        "features": api.FEATURES,
        "server_id": server_id(),
        "browser_download_mode": BROWSER_DOWNLOAD_MODE,
        "save_directory": DOWNLOAD_DIR if folder_ok else None,
        # `away`: the music folder cannot be reached (a drive not mounted); asking looks again.
        "library": {"mode": "none" if BROWSER_DOWNLOAD_MODE else "local", **({"away": True} if folder.away() else {})},
        "compact": (not BROWSER_DOWNLOAD_MODE) and compact.available(),
        "sources": sources.describe(),
        "auth": sign_in,
        "public_url": settings.get_text("public_url").strip().rstrip("/") or None,
        "tag_separator": settings.tag_separator(),
    }


@router.get("/info")
def video_info(url: str = Query(..., description="A link a source plugin handles")):
    """Metadata for a link, from its source plugin."""
    try:
        return sources.info(url)
    except sources.NoSource as e:
        raise HTTPException(status_code=404, detail=str(e))  # our own fixed sentences (sources.py)
    except Exception as e:
        raise HTTPException(status_code=400, detail=friendly_download_error(e, "info"))


@router.get("/source-search")
@router.get("/yt-search", include_in_schema=False)  # the pre-plugin name
def source_search(q: str = Query(..., description="Free-text search query"),
                  source: Optional[str] = Query(None, description="Source id; the first one with search by default")):
    """Search a source and return up to 30 pickable results (for input that is not a link)."""
    try:
        return {"results": sources.search(q, 30, source)}
    except sources.NoSource as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=friendly_download_error(e, "search"))


@router.get("/source-items")
def source_items(url: str = Query(..., description="A link a source plugin handles")):
    """The tracks of a link to several (an album, a playlist, a show) to pick from, as `results` like a search;
    `results: null` when the link names one track or no plugin lists it (open it with /search). `total`: how many it
    holds when only the first are here. 410: the list is private or gone."""
    try:
        got = sources.items(url)
        return {"results": got, **({"total": got.total} if got and got.total else {})}
    except sources.NoSource as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        log.warning("source-items: %s", e, exc_info=True)
        if getattr(e, "missing", False):
            raise HTTPException(status_code=410, detail="This list is private or does not exist.")
        raise HTTPException(status_code=400, detail=sources.friendly_error(e) or "This link is not one a source can open.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=friendly_download_error(e, "search"))


@router.get("/source-kind")
def source_kind(url: str = Query(..., description="A link a source plugin handles")):
    """Whether a link names a list ("list") or one track ("one"), from the address alone; "" when no plugin tells.
    `source`: the plugin it belongs to, "" when none."""
    return {"kind": sources.kind(url), "source": sources.owner(url)}


@router.get("/progress/{session_id}")
async def get_progress(session_id: str):
    """Get progress for a specific session"""
    p = dict(download_progress.get(session_id, {"status": "not_started", "progress": 0}))
    if isinstance(p.get("message"), str):
        p["message"] = plain_paths(p["message"])  # an error names folders by role (config.plain_paths)
    return p


@router.get("/search")
def search_video(
    request: Request,
    background_tasks: BackgroundTasks,
    url: str = Query(..., description="A link a source plugin handles")
):
    """Look up a link through its source plugin and start caching its audio in the background."""
    # It starts a download: only for the app's own calls, never for a link opened from another page (the browser
    # marks those as a navigation, and would send the sign-in cookie with it).
    if request.headers.get("sec-fetch-mode") == "navigate" or request.headers.get("sec-fetch-dest") == "document":
        raise HTTPException(status_code=403, detail="Search from Ametone's Import tab.")
    try:
        # 1. Which source, and its item id
        video_id = sources.item_id(url)

        # 2. Its metadata (quick, no download)
        info = sources.info(url)

        # 3. Any length previews: the preview renders lazily around the playhead (no length limit). Some videos
        #    (live, premieres) report no duration at all; that must not break the search either.
        info['can_preview'] = True
        # Pre-cache in the background regardless of preview limit, so a later
        # /save can reuse it (the only gate is whether we *stream* a preview).
        background_tasks.add_task(precache_with_progress, url)

        # New search -> drop other videos' preview chunks (keeps this video's).
        background_tasks.add_task(clear_other_video_cache, video_id)
        background_tasks.add_task(cleanup_cache)
        
        # Pass upload_date to frontend for year pre-population
        if info.get('upload_date'):
            info['upload_date'] = info['upload_date']  # YYYYMMDD format
        
        return info

    except sources.NoSource as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        log.warning("search: %s", e, exc_info=True)
        raise HTTPException(status_code=400, detail="This link is not one a source can open.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=friendly_download_error(e, "info"))


@router.post("/upload")
async def upload_source(file: Optional[UploadFile] = File(None), staged: Optional[str] = Form(None)):
    """Open an uploaded audio file as a source: into the work cache under an id from its content, probed, with its own
    tags and cover for the form. Answers like /search."""
    import secrets
    from ..render import probe_audio, get_audio_duration, read_audio_tags, normalize_cover
    if file is None:  # a file sent in pieces first (uploads.py)
        from .. import accounts, uploads
        if not staged:
            raise HTTPException(status_code=400, detail="Send a file.")
        try:
            file = uploads.take([staged], accounts.me())[0]
        except uploads.UploadError as e:
            raise HTTPException(status_code=e.status, detail=str(e))  # uploads.py: fixed sentences

    ext = os.path.splitext(file.filename or "")[1].lower().lstrip(".")
    if ext not in ALLOWED_UPLOAD_EXTS:
        raise HTTPException(status_code=400, detail="This file type is not supported. Upload an audio file.")

    # The id comes from the file's content: the same file opened again is the same source, so a save updates its track.
    from .. import dupes
    ensure_cache_dirs()
    tmp = os.path.join(CACHE_DIR, f"up-{secrets.token_hex(6)}.{ext}")
    try:
        with open(tmp, "wb") as out:
            shutil.copyfileobj(file.file, out)
    finally:
        await file.close()
    source_id = "up" + dupes.fingerprint(tmp)[:12]
    dest = os.path.join(CACHE_DIR, f"{source_id}.{ext}")
    if os.path.exists(dest) and not dupes.same_bytes(tmp, dest):
        # Another file with the same size and ends (the print reads only those): never put it in place of that one.
        source_id = "up" + dupes.full_hash(tmp)[:12]
        dest = os.path.join(CACHE_DIR, f"{source_id}.{ext}")
    os.replace(tmp, dest)

    duration = get_audio_duration(dest)
    if not duration:
        try: os.remove(dest)
        except OSError: pass
        raise HTTPException(status_code=400, detail="Could not read that file as audio.")

    probe = probe_audio(dest)
    tags = read_audio_tags(dest)

    thumbnail = None
    cover = tags.get("cover")
    if cover:
        try:
            data, mime = normalize_cover(cover[0])
            if data:
                thumbnail = "data:%s;base64,%s" % (mime, base64.b64encode(data).decode())
        except Exception:
            thumbnail = None

    clear_other_video_cache(source_id)   # a new source drops other sources' preview chunks
    return {
        "video_id": source_id,
        "is_upload": True,
        "title": tags.get("title") or os.path.splitext(file.filename or "")[0],
        "author": tags.get("artist"),
        "album": tags.get("album"),
        "year": tags.get("year"),
        "genre": tags.get("genre"),
        "composer": tags.get("composer"),
        "subtitle": tags.get("subtitle"),
        "duration": duration,
        "thumbnail": thumbnail,
        "lossless": probe.get("lossless", False),
        "src_ext": ext,
    }


@router.post("/save")
def save_audio(
    background_tasks: BackgroundTasks,
    url: Optional[str] = Query(None, description="A link a source plugin handles (or use source_id)"),
    source_id: Optional[str] = Query(None, description="Id of an already-cached source (e.g. an upload) — use instead of url"),
    output_format: str = Query("auto", description="Export format: auto|mp3|flac|wav"),
    custom_filename: Optional[str] = Query(None, description="Override the auto-generated filename (no extension)"),
    start_time: Optional[float] = Query(None, description="Start time in seconds"),
    end_time: Optional[float] = Query(None, description="End time in seconds"),
    trim_silence: bool = Query(True, description="Trim leading/trailing silence"),
    silence_thresh: float = Query(-40.0, description="Silence threshold in dBFS (-60 to -20, higher = more aggressive)"),
    eq_preset: Optional[str] = Query(None, description="Equalizer preset"),
    mbc_preset: Optional[str] = Query(None, description="Multiband compressor preset"),
    normalize: bool = Query(True, description="Apply loudness normalization"),
    normalize_i: float = Query(-16.0, description="Target loudness in LUFS"),
    enhance_mode: Optional[str] = Query(None, description="Enhancement mode: Restore/Vocal/Crisp/Warmth"),
    enhance_intensity: float = Query(1.5, description="Enhancement intensity"),
    original: bool = Query(False, description="Bypass all processing"),
    fx: Optional[str] = Query(None, description="JSON of fx_chain.Fx: the full effect set (preferred over the single fields)"),
    session_id: Optional[str] = Query(None, description="Optional session ID for progress tracking"),
    meta_title: Optional[str] = Query(None, description="Title metadata tag"),
    meta_artist: Optional[str] = Query(None, description="Artist metadata tag"),
    meta_album: Optional[str] = Query(None, description="Album metadata tag"),
    meta_genre: Optional[str] = Query(None, description="Genre metadata tag"),
    meta_year: Optional[str] = Query(None, description="Year metadata tag"),
    meta_composer: Optional[str] = Query(None, description="Composer metadata tag"),
    meta_subtitle: Optional[str] = Query(None, description="Subtitle metadata tag (ID3 TIT3, Vorbis SUBTITLE)"),
    delimiter: str = Query("|", description="Delimiter used between artist/genre tags"),
    later: bool = Query(False, description="Review Later: the saved track goes into Unresolved"),
    # Sent in the POST body (not the query string): a base64 cover image can be
    # large and would blow past URL/header length limits if put in the URL.
    metadata_json: Optional[str] = Body(None, embed=True, description="JSON string with custom_tags and thumbnail_base64")
):
    """Render a source with its effects and details: into the library, or as a download in Browser Download mode."""
    try:
        # 1. Resolve the source: a link OR an already-cached upload.
        from ..render import resolve_output_format
        video_id, source_path = resolve_source(url, source_id)
        is_upload = source_path is not None
        out_fmt = resolve_output_format(output_format, source_path) if is_upload \
            else (output_format if output_format in ("mp3", "flac", "wav") else "mp3")

        # 2. Setup session
        if not session_id:
            session_id = uuid.uuid4().hex[:8]
        
        download_progress[session_id] = {"status": "starting", "phase": "cache", "progress": 0}

        # Unified progress: the renderer reports (phase, percent) for both the
        # cache download and the single FFmpeg processing pass.
        proc_log = {"step": 0, "span": None}

        def on_progress(phase: str, percent: float):
            download_progress[session_id] = {
                "status": "caching" if phase == "cache" else "processing",
                "phase": phase,
                "progress": round(percent, 1),
            }
            # One INFO line per 10% of the processing phase.
            step = int(percent // 10) * 10
            if phase == "process" and 0 < step < 100 and step > proc_log["step"]:
                proc_log["step"] = step
                if proc_log["span"] is None:
                    src = source_path or find_cache_file(CACHE_DIR, video_id)
                    d = get_audio_duration(src) if src else None
                    m, sec = divmod(int(d or 0), 60)
                    h, m = divmod(m, 60)
                    proc_log["span"] = (f" ({h}:{m:02d}:{sec:02d} source)" if h else f" ({m}:{sec:02d} source)") if d else ""
                log.info("save %s: processing %d%%%s", session_id, step, proc_log["span"])

        # 3. Parse extra metadata (custom tags + cover) once.
        custom_tags = []
        thumbnail_base64 = None
        if metadata_json:
            try:
                extra = json.loads(metadata_json)
                custom_tags = extra.get('custom_tags', []) or []
                thumbnail_base64 = extra.get('thumbnail_base64')
            except Exception as e:
                log.warning("Failed to parse metadata_json: %s", e)

        composer_from_json = next(
            (t.get('value') for t in custom_tags
             if t.get('key', '').lower() == 'composer'), None)
        composer = meta_composer or composer_from_json

        # Several albums: the first is the file name's, the index's and the ALBUM tag's; all of them go to the sidecar and
        # an ALBUMS tag.
        albums = split_multi(meta_album, delimiter)
        meta_album_first = albums[0] if albums else None

        # 4. Build filename "Title (Album) - Artist (Composer).<fmt>", or use the
        #    user's custom override. The base doubles as the track-identity key.
        filename_base = save_filename_base(video_id, is_upload, url, custom_filename,
                                           meta_title, meta_album_first, meta_artist,
                                           composer, delimiter, subtitle=meta_subtitle)
        filename_to_use = filename_base + "." + out_fmt

        # 5. Determine output directory based on mode
        if BROWSER_DOWNLOAD_MODE:
            # Use temp directory for browser downloads
            output_dir = tempfile.mkdtemp(prefix="yt2mp3_")
            final_path = os.path.join(output_dir, filename_to_use)
        else:
            # Handle duplicates for server save mode
            final_path = get_unique_path(DOWNLOAD_DIR, filename_to_use)
            output_dir = DOWNLOAD_DIR

        final_filename = os.path.basename(final_path)
        output_filename_base = os.path.splitext(final_filename)[0]

        # 6. Build user metadata dict for ID3 embedding
        user_metadata = {'delimiter': delimiter}
        if meta_title: user_metadata['title'] = meta_title
        if meta_artist: user_metadata['artist'] = meta_artist
        if meta_album: user_metadata['album'] = meta_album
        if meta_genre: user_metadata['genre'] = meta_genre
        if meta_year: user_metadata['year'] = meta_year
        if meta_composer: user_metadata['composer'] = meta_composer
        if meta_subtitle: user_metadata['subtitle'] = meta_subtitle
        if custom_tags: user_metadata['custom_tags'] = custom_tags
        if thumbnail_base64: user_metadata['thumbnail_base64'] = thumbnail_base64

        # 7. Download (or use cached upload) and Process
        ensure_cache_dirs()
        try:
            fx_obj = Fx.from_json(fx) if fx else None
        except (ValueError, TypeError) as e:
            log.warning("save: bad effect settings: %s", e)
            raise HTTPException(status_code=400, detail="These effect settings are not valid.")
        output_path = render_track(
            url=url,
            source_path=source_path,
            output_format=out_fmt,
            output_dir=output_dir,
            filename=output_filename_base,
            start_time=start_time,
            end_time=end_time,
            trim_silence_flag=False if original else trim_silence,
            silence_thresh=silence_thresh,
            eq_preset=None if original else eq_preset,
            mbc_preset=None if original else mbc_preset,
            enhance_mode=None if original else enhance_mode,
            enhance_intensity=enhance_intensity,
            normalize=False if original else normalize,
            normalize_i=normalize_i,
            original=original,
            user_metadata=user_metadata if user_metadata else None,
            cache_dir=CACHE_DIR,
            on_progress=on_progress,
            fx=fx_obj,
        )
        
        # Library mode: keep the source as the original, write the sidecar and index the track. A remote-library backend
        # uploads the result to the library's server instead.
        effects = {
            "start_time": start_time, "end_time": end_time,
            "trim_silence": False if original else trim_silence,
            "silence_thresh": silence_thresh,
            "eq_preset": None if original else eq_preset,
            "mbc_preset": None if original else mbc_preset,
            "enhance_mode": None if original else enhance_mode,
            "enhance_intensity": enhance_intensity,
            "normalize": False if original else normalize,
            "normalize_i": normalize_i,
            "original": original,
        }
        if fx_obj is not None:   # additive sidecar key: the full effect set
            effects["fx"] = {**fx_obj.render_dict(), "fade_in": fx_obj.fade_in, "fade_out": fx_obj.fade_out}
        save_meta = {"title": meta_title, "artist": meta_artist, "album": meta_album, "genre": meta_genre,
                     "year": meta_year, "composer": meta_composer, "subtitle": meta_subtitle, "delimiter": delimiter,
                     "custom_tags": custom_tags, "later": later}
        uploaded = False
        if not BROWSER_DOWNLOAD_MODE:
            original_dest = archive_original(CACHE_DIR, video_id, ORIGINALS_DIR)
            final_path, final_filename = record_saved_track(
                video_id=video_id, url=url, start_time=start_time, end_time=end_time,
                filename_base=filename_base, final_path=final_path, original_dest=original_dest,
                effects=effects, meta=save_meta)
            output_path = final_path
            # Default artist image from the channel pfp (background, best-effort).
            first_artist = (split_multi(meta_artist, delimiter) or [None])[0]
            if url and first_artist:
                background_tasks.add_task(fetch_artist_pfp_task, url, first_artist)

        elif remote_mode():
            def on_upload(pct: float):
                download_progress[session_id] = {"status": "uploading", "phase": "upload", "progress": round(pct, 1)}
            on_upload(0)
            original_src = source_path or find_cache_file(CACHE_DIR, video_id)
            res = remote.upload_track(
                {"video_id": video_id, "url": url, "start_time": start_time, "end_time": end_time,
                 "filename_base": filename_base, "effects": effects, "meta": save_meta},
                output_path, original_src, on_upload)
            shutil.rmtree(output_dir, ignore_errors=True)
            output_path, final_filename, uploaded = res.get("path"), res.get("filename", final_filename), True

        # 7. Final progress update
        browser_download = BROWSER_DOWNLOAD_MODE and not uploaded
        download_progress[session_id] = {
            "status": "finished",
            "progress": 100,
            "path": output_path,
            "filename": final_filename,
            "browser_download": browser_download,
            "track_id": None if browser_download else resolve_track_id(video_id, start_time, end_time, filename_base)
        }

        if browser_download:
            with _ready_lock:
                _ready[os.path.realpath(output_path)] = output_dir
            return {
                "status": "success",
                "message": "Ready for download",
                "browser_download": True,
                "download_path": output_path,
                "filename": final_filename
            }
        else:
            return {
                "status": "success",
                "message": f"Saved to {output_path}",
                "browser_download": False,
                "path": output_path,
                "filename": final_filename
            }


    except Exception as e:
        msg = friendly_download_error(e, "save")
        if session_id in download_progress:
            download_progress[session_id] = {"status": "error", "message": msg}
        raise HTTPException(status_code=500, detail=msg)


@router.post("/save/peek")
def save_peek(
    url: Optional[str] = Query(None),
    source_id: Optional[str] = Query(None),
    start_time: Optional[float] = Query(None),
    end_time: Optional[float] = Query(None),
    custom_filename: Optional[str] = Query(None),
    meta_title: Optional[str] = Query(None),
    meta_artist: Optional[str] = Query(None),
    meta_album: Optional[str] = Query(None),
    meta_composer: Optional[str] = Query(None),
    meta_subtitle: Optional[str] = Query(None),
    delimiter: str = Query("|"),
    item_duration: Optional[float] = Query(None, description="The source item's length, for `has_whole` on older tracks"),
    metadata_json: Optional[str] = Body(None, embed=True),
):
    """Would this save update a track that exists? The same name and id rules as /save, for the warning before it.
    `has_whole`: the library holds the source item whole under any name (an import of several leaves it)."""
    if BROWSER_DOWNLOAD_MODE:
        return {"exists": False}
    try:
        video_id, source_path = resolve_source(url, source_id)
    except HTTPException:
        return {"exists": False}
    custom_tags = []
    if metadata_json:
        try:
            custom_tags = json.loads(metadata_json).get("custom_tags") or []
        except Exception:
            pass
    composer = meta_composer or next(
        (t.get("value") for t in custom_tags
         if t.get("key", "").lower() == "composer"), None)
    albums = split_multi(meta_album, delimiter)
    base = save_filename_base(video_id, source_path is not None, url,
                              custom_filename, meta_title,
                              albums[0] if albums else None, meta_artist,
                              composer, delimiter, subtitle=meta_subtitle)
    track_id = resolve_track_id(video_id, start_time, end_time, base)
    sc = read_sidecar(track_id)
    return {"exists": sc is not None, "track_id": track_id, "has_whole": has_whole(video_id, item_duration),
            "title": (sc or {}).get("metadata", {}).get("title"),
            "filename": (sc or {}).get("filename")}


# Browser downloads waiting to be fetched: real file path -> its own work folder (made by /save with mkdtemp).
_ready: dict = {}
_ready_lock = threading.Lock()


@router.get("/download-file")
async def download_file(
    path: str = Query(..., description="Path to the file to download"),
    filename: str = Query(..., description="Filename for the download"),
    background_tasks: BackgroundTasks = None
):
    """Stream a finished browser download (browser download mode) once, then delete its own work folder. Only a file
    this server has just made for that (`_ready`, filled by /save) is served; any other path is refused."""
    real = os.path.realpath(path)
    with _ready_lock:
        work_dir = _ready.pop(real, None)
    if not work_dir or not os.path.isfile(real):
        raise HTTPException(status_code=404, detail="File not found")
    path = real

    def cleanup_temp():
        shutil.rmtree(work_dir, ignore_errors=True)

    # Schedule cleanup after response is sent
    if background_tasks:
        background_tasks.add_task(cleanup_temp)

    import urllib.parse
    encoded_filename = urllib.parse.quote(filename)
    mime = {"flac": "audio/flac", "wav": "audio/wav", "mp3": "audio/mpeg"}.get(
        os.path.splitext(path)[1].lower().lstrip("."), "audio/mpeg")

    return FileResponse(
        path,
        media_type=mime,
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{encoded_filename}"}
    )


@router.get("/cache-status")
async def cache_status(url: str = Query(..., description="The link to check the cache for")):
    """Check if audio is cached for this URL, plus live download progress."""
    try:
        video_id = sources.item_id(url)
        # A partial download (.part) is not a cache hit (it made the UI stop polling at ~2%).
        cached = find_cache_file(CACHE_DIR, video_id) is not None
        prog = cache_progress.get(video_id, {})
        progress = 100.0 if cached else float(prog.get("progress", 0.0))
        return {
            "cached": cached,
            "progress": progress,
            "status": prog.get("status", "done" if cached else "idle"),
            **({"message": prog["message"]} if prog.get("message") else {}),
        }
    except Exception:
        return {"cached": False, "progress": 0.0, "status": "idle"}


@router.get("/silence-info")
def silence_info(
    url: Optional[str] = Query(None, description="The link to analyze (or use source_id)"),
    source_id: Optional[str] = Query(None, description="Id of an already-cached source (upload)"),
    silence_thresh: float = Query(-40.0)
):
    """Leading and trailing silence of the cached audio; (0, 0) when it cannot be measured."""
    from ..render import get_silence_offsets
    try:
        video_id, source_path = resolve_source(url, source_id)
        ckey = f"{video_id}|{silence_thresh}"
        if ckey in silence_cache:
            return silence_cache[ckey]
        ensure_cache_dirs()
        cache_file = source_path or sources.fetch_to_cache(url, CACHE_DIR)
        start, end = get_silence_offsets(cache_file, silence_thresh=silence_thresh)
        result = {"leading_silence": start, "trailing_silence": end}
        silence_cache[ckey] = result
        return result
    except Exception as e:
        # Log the error but return defaults so playback can continue
        log.warning("silence-info failed for %s: %s", url, e, exc_info=True)
        return {"leading_silence": 0, "trailing_silence": 0, "error": friendly_download_error(e, "fetch")}
