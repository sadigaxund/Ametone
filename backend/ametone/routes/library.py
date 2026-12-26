"""Saved tracks: list, detail, edits, stats marks, reprocess, delete, cover and audio, import and upload."""
import datetime
import json
import os
import shutil
from fastapi import APIRouter, BackgroundTasks, Body, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import FileResponse
from typing import Optional
from .. import accounts, changes, compact, covers, dupes, envelope, folder, history, library_files, merge, stats, trash, writeback
from ..render import clean_effects, find_original, merge_effects, get_audio_duration, read_cover, reprocess_from_original, true_format
from ..own_tmp import own_tmp
from ..config import DOWNLOAD_DIR, HOT_DIR, META_DIR, ORIGINALS_DIR, PLAYLISTS_DIR, db, log
from ..database import split_values
from ..jobs import ALLOWED_UPLOAD_EXTS
from .facets import fetch_artist_pfp_task
from ..store import SIDECAR_LOCK, _abs, _note_served, _require_library, adopt_file, apply_metadata_edit, cleanup_stale_sidecars, discover_unindexed, get_unique_path, in_order, not_set_aside, read_sidecar, record_saved_track, resolve_tracks, sanitize, sidecar_path_for, split_multi, sync_pending_file, write_sidecar

router = APIRouter()


@router.get("/library/originals/{video_id}")
def library_original_exists(video_id: str):
    """Whether the owner already archived this source (a remote backend then skips uploading it)."""
    _require_library()
    from .. import sources
    if not sources.valid_id(video_id):
        raise HTTPException(status_code=400, detail="Not a source id.")
    return {"exists": find_original(ORIGINALS_DIR, video_id) is not None}


@router.post("/library/upload")
def library_upload(
    background_tasks: BackgroundTasks,
    meta: str = Form(..., description="JSON: video_id, url, start_time, end_time, filename_base, effects, meta"),
    audio: UploadFile = File(..., description="The finished, tagged audio file"),
    original: Optional[UploadFile] = File(None, description="The source audio, when the owner has none yet"),
):
    """Save a track rendered elsewhere (a desktop in remote-library mode): same identity, sidecar and index as /save."""
    _require_library()
    try:
        m = json.loads(meta)
        video_id, filename_base = str(m["video_id"]), str(m["filename_base"])
    except (ValueError, KeyError, TypeError) as e:
        log.warning("upload: bad metadata: %s", e)
        raise HTTPException(status_code=400, detail="The track details are not valid.")
    from .. import sources
    if not sources.valid_id(video_id) or "/" in filename_base or "\\" in filename_base or filename_base.startswith("."):
        raise HTTPException(status_code=400, detail="The track details are not valid.")
    ext = os.path.splitext(audio.filename or "")[1].lower()
    if ext not in (".mp3", ".flac", ".wav"):
        raise HTTPException(status_code=400, detail="Audio must be mp3, flac or wav")
    final_path = get_unique_path(DOWNLOAD_DIR, filename_base + ext)
    tmp = final_path + ".part"
    with open(tmp, "wb") as f:
        shutil.copyfileobj(audio.file, f, 1024 * 1024)
    os.replace(tmp, final_path)
    original_dest = find_original(ORIGINALS_DIR, video_id)
    if original is not None and original_dest is None:
        oext = os.path.splitext(original.filename or "")[1].lower() or ".audio"
        os.makedirs(ORIGINALS_DIR, exist_ok=True)
        original_dest = os.path.join(ORIGINALS_DIR, video_id + oext)
        with open(original_dest + ".part", "wb") as f:
            shutil.copyfileobj(original.file, f, 1024 * 1024)
        os.replace(original_dest + ".part", original_dest)
    meta_d = m.get("meta") if isinstance(m.get("meta"), dict) else {}
    cut = clean_effects({"start_time": m.get("start_time"), "end_time": m.get("end_time")})
    final_path, final_filename = record_saved_track(
        video_id=video_id, url=m.get("url"), start_time=cut.get("start_time"), end_time=cut.get("end_time"),
        filename_base=filename_base, final_path=final_path, original_dest=original_dest,
        effects=clean_effects(m.get("effects")), meta=meta_d)
    first_artist = (split_multi(meta_d.get("artist"), meta_d.get("delimiter") or "|") or [None])[0]
    if m.get("url") and first_artist:
        background_tasks.add_task(fetch_artist_pfp_task, m["url"], first_artist)
    return {"status": "success", "message": f"Saved to {final_path}", "browser_download": False,
            "path": final_path, "filename": final_filename}


@router.get("/library")
def library_list(since: Optional[str] = None):
    """Every saved track, newest first, with its listening (`listened`, skips, `recent_plays`). `?since=<rev>` answers
    only what changed since that list and the ids that went (`removed`), or the whole list for an unknown rev."""
    _require_library()
    return changes.answer(accounts.uid() or "", library_rows(), since)


def library_rows() -> list:
    """Every track as this request's account sees it."""
    items = accounts.overlay(db.get_library())
    heard = stats.per_track()
    for it in items:
        _listing(it, heard)
    return items


def _listing(it: dict, heard: dict) -> dict:
    """A /library row's extra fields: its listening from Stats and its picture's address."""
    h = heard.get(it.get("track_id") or "") or {}
    it["listened"] = round(h.get("s", 0))
    it["skips"] = h.get("k", 0)
    it["recent_plays"] = h.get("r", 0)
    # The picture's own address once it was seen: tracks sharing a picture share one copy. "": it has none.
    ch = covers.known_hash(it.get("track_id") or "", it.get("updated_at") or "")
    if ch is not None:
        it["cover_hash"] = ch
    return it


def library_row(track_id: str) -> Optional[dict]:
    """One track's row exactly as /library lists it, so a page can put it into its list in place."""
    row = next((it for it in db.get_library() if it.get("track_id") == track_id), None)
    return _listing(accounts.overlay([row])[0], stats.per_track()) if row else None


_size_cache: dict = {}


@router.get("/library/sizes")
def library_sizes():
    """Bytes of every playable track, so a device can plan its offline budget before downloading.
    Cached per path and updated_at: a re-save changes updated_at, so a stale size is never reused."""
    _require_library()
    out, small = {}, {}
    for it in db.get_library():
        rel = it.get("rel_path")
        if not rel or it.get("unresolved"):
            continue
        key = (rel, it.get("updated_at"))
        size = _size_cache.get(key)
        if size is None:
            try:
                size = os.path.getsize(_abs(rel))
            except OSError:
                continue
            _size_cache[key] = size
        out[it["id"]] = size
        c = compact.ready(it.get("track_id"), compact.version(it))
        if c:
            try:
                small[it["id"]] = os.path.getsize(c)
            except OSError:
                pass
    return {"sizes": out, "compact": small}


@router.get("/library/trash")
def library_trash():
    """What is in the Trash, newest first, with the days left before it goes for good."""
    _require_library()
    return {"items": trash.items(), "days": trash.DAYS}


@router.post("/library/trash/{track_id}/restore")
def library_trash_restore(track_id: str):
    _require_library()
    try:
        out = trash.restore(track_id)
        out["item"] = library_row(track_id)  # the row as /library lists it (servers from 2026.12.5)
        return out
    except trash.TrashError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.delete("/library/trash/{track_id}")
def library_trash_delete(track_id: str):
    """Delete one track in the Trash for good (admins)."""
    _require_library()
    try:
        trash.delete_forever(track_id)
    except trash.TrashError as e:
        raise HTTPException(status_code=404, detail=str(e))
    return {"deleted": True}


@router.post("/library/trash/empty")
def library_trash_empty():
    """Empty the Trash (admins): everything in it goes for good."""
    _require_library()
    return {"deleted": trash.empty()}


@router.get("/library/{audio_id}")
def library_detail(audio_id: int):
    _require_library()
    detail = db.get_audio_detail(audio_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Track not found")
    # The separator the track was saved with: its custom tags' values are joined with it.
    meta = (read_sidecar(detail.get("track_id") or "") or {}).get("metadata") or {}
    return {**accounts.overlay([detail])[0], "delimiter": meta.get("delimiter")}


@router.post("/library/rebuild")
def library_rebuild():
    """Re-index the DB from the on-disk sidecars (stale entries are purged first)."""
    _require_library()
    cleanup_stale_sidecars()
    writeback.flush()  # the rebuild reads the folder itself
    n = db.rebuild_from_sidecars(META_DIR, DOWNLOAD_DIR)
    db.rebuild_playlists_from_sidecars(PLAYLISTS_DIR)
    return {"indexed": n}


@router.post("/library/look")
def library_look():
    """Look Again: look for the files of tracks that lost them, by name, size and date in the whole music folder."""
    _require_library()
    if folder.away():
        return {"away": True, "found": 0, "missing": 0}
    found = library_files.look()["found"]
    return {"away": False, "found": len(found), "missing": sum(1 for r in db.track_files() if r["missing"])}


@router.post("/library/discover")
def library_discover(recursive: bool = Query(False)):
    """Adopt audio files in the library that have no track yet: the top folder, or every folder with `recursive`."""
    _require_library()
    return {"discovered": discover_unindexed(recursive=recursive)}


@router.post("/library/resolve")
def library_resolve(payload: dict = Body(...)):
    """Resolve: these tracks leave Unresolved with their details as they are."""
    _require_library()
    ids = [int(i) for i in (payload.get("ids") or []) if str(i).lstrip("-").isdigit()]
    done = resolve_tracks(ids)
    # `ids`: which ones left Unresolved, so a page can change just those rows (servers from 2026.12.5).
    return {"resolved": len(done), "ids": done}


@router.post("/library/set-aside")
def library_set_aside(payload: dict = Body(...)):
    """Move to Unresolved: these tracks leave the library's lists until they are resolved. Nothing else changes."""
    _require_library()
    ids = [int(i) for i in (payload.get("ids") or []) if str(i).lstrip("-").isdigit()]
    return {"ids": resolve_tracks(ids, back=True)}


def _import_folder(raw: str) -> str:
    """Where an imported file goes: a folder keeps its subfolders, a loose file goes to the top folder. Parts are cleaned
    before hidden and ".." parts are dropped, and the result must stay inside the library."""
    parts = [sanitize(p) for p in raw.split("/")[:-1]]
    parts = [p for p in parts if p and not p.startswith(".")]
    folder = os.path.realpath(os.path.join(DOWNLOAD_DIR, *parts))
    root = os.path.realpath(DOWNLOAD_DIR)
    if folder != root and not folder.startswith(root + os.sep):
        raise HTTPException(status_code=400, detail="That folder is outside the library.")
    return folder


def _import_folder_image(raw: str, data: bytes) -> None:
    folder = _import_folder(raw)
    dest = os.path.join(folder, os.path.basename(raw).lower())
    if os.path.exists(dest):
        return
    os.makedirs(folder, exist_ok=True)
    with open(dest, "wb") as out:
        out.write(data)


@router.post("/library/import/check")
def library_import_check(payload: dict = Body(...)):
    """Which of these files are in the library already, by the page's fingerprint (dupes.fingerprint), so nothing is
    uploaded to ask. Answers {already: {key: title}}."""
    _require_library()
    index = dupes.Index()
    already = {}
    for f in (payload.get("files") or [])[:5000]:
        try:
            it = index.known(int(f["size"]), str(f["fp"]))
        except (KeyError, TypeError, ValueError):
            continue
        if it:
            already[str(f.get("key"))] = it.get("title") or ""
    return {"already": already}


@router.post("/library/import")
async def library_import(files: list[UploadFile] = File(None), staged: list[str] = Form(None), later: bool = Form(False)):
    """Import uploaded files straight into the library, folders with their subfolders; `later` puts them in Unresolved.
    (/upload instead stages one file for Import's editor.)"""
    _require_library()
    import tempfile
    from ..config import CACHE_ROOT
    from .. import uploads
    files = list(files or [])
    if staged:  # files sent in pieces first (uploads.py), with their folder paths
        try:
            files += uploads.take(staged, accounts.me())
        except uploads.UploadError as e:
            raise HTTPException(status_code=e.status, detail=str(e))
    if not files:
        raise HTTPException(status_code=400, detail="Send files.")
    imported, errors, already = [], [], []
    index = dupes.Index()
    folder_images = []   # folder images, brought along only where a track of their folder came in
    used_folders = set()
    tmp_dir = os.path.join(CACHE_ROOT, "import-tmp")
    os.makedirs(tmp_dir, exist_ok=True)
    for file in files:
        raw = (file.filename or "").replace("\\", "/")
        name = os.path.basename(raw)
        ext = os.path.splitext(name)[1].lower().lstrip(".")
        if ext not in ALLOWED_UPLOAD_EXTS:
            if name.lower() in ("cover.jpg", "folder.jpg", "cover.png", "folder.png", "front.jpg") and "/" in raw:
                folder_images.append((raw, await file.read()))
            else:
                errors.append({"filename": name, "error": f"unsupported type '.{ext}'"})
            await file.close()
            continue
        # Into a temporary file first: a copy of something already in the library is dropped before any folder is made.
        fd, tmp = tempfile.mkstemp(dir=tmp_dir, suffix=f".{ext}")
        try:
            with os.fdopen(fd, "wb") as out:
                shutil.copyfileobj(file.file, out)
        finally:
            await file.close()
        same = index.find(tmp)
        if same:
            os.remove(tmp)
            already.append({"filename": name, "source": raw, "title": same.get("title") or "", "id": same.get("id"), "track_id": same.get("track_id") or same.get("youtube_id")})
            continue
        if not get_audio_duration(tmp):
            os.remove(tmp)
            errors.append({"filename": name, "error": "not readable as audio"})
            continue
        tmp, ext = true_format(tmp, ext)
        base = sanitize(os.path.splitext(name)[0]) or "import"
        folder = _import_folder(raw)
        os.makedirs(folder, exist_ok=True)
        used_folders.add(folder)
        dest = get_unique_path(folder, f"{base}.{ext}")
        shutil.move(tmp, dest)
        rel = os.path.normpath(os.path.relpath(dest, DOWNLOAD_DIR))
        back = library_files.link(dest)  # the file of a track that had lost it
        track_id = back or adopt_file(dest, rel, later=later, name=name)
        audio_id = db.upsert_from_sidecar(read_sidecar(track_id), f"{track_id}.json")
        index.add(dest, {"id": audio_id, "title": base, "track_id": track_id})
        imported.append({"filename": os.path.basename(dest), "source": raw, "track_id": track_id,
                         "id": audio_id, "unresolved": bool((read_sidecar(track_id) or {}).get("unresolved"))})
    for raw, data in folder_images:
        top = _import_folder(raw)
        if any(f == top or f.startswith(top + os.sep) for f in used_folders):  # its folder or one inside it got tracks
            _import_folder_image(raw, data)
    return {"imported": imported, "errors": errors, "already": already}


@router.patch("/library/{audio_id}")
def library_patch(audio_id: int, payload: dict = Body(...)):
    """Edit a track's details: new tags in the file, a rename when the name changes, then the sidecar and the index."""
    _require_library()
    detail = db.get_audio_detail(audio_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Track not found")
    # An edit made while the server was away carries `base` and when it was made: the last edit wins per detail.
    track_id = detail.get("track_id") or detail["youtube_id"]
    payload, kept, notes = merge.merge_edit(detail, payload, read_sidecar(track_id), accounts.me())
    if set(payload) - {"delimiter"}:
        out = apply_metadata_edit(detail, payload, notes=notes)
    else:
        # Nothing differs: saved all the same, so it leaves Unresolved like after any edit.
        if detail.get("unresolved") and resolve_tracks([audio_id]):
            detail = db.get_audio_detail(audio_id)
        out = dict(detail)
        if notes["lost"]:  # nothing to apply, and the values that lost are still kept
            with SIDECAR_LOCK:
                sc = read_sidecar(track_id)
                if sc is not None:
                    merge.stamp(sc, {}, {}, accounts.me(), notes)
                    write_sidecar(track_id, sc)
    if kept:
        out = {**out, "kept_server": kept}
    return out


@router.get("/library/{audio_id}/history")
def library_history(audio_id: int):
    """The track's last 10 saves, newest first: when, who, and each changed value before and after (history.py)."""
    _require_library()
    detail = db.get_audio_detail(audio_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Track not found")
    return {"items": history.shown(read_sidecar(detail.get("track_id") or detail["youtube_id"]) or {})}


@router.post("/library/batch-edit")
def library_batch_edit(payload: dict = Body(...)):
    """One change across the library: rename_key / delete_key a custom tag, or replace_value of a field (exact,
    case-insensitive; an empty replace removes it). Each track goes through the same edit as a PATCH."""
    _require_library()
    op = payload.get("op")
    affected = []

    def norm(s):
        return str(s or "").strip().lower()

    def key_of(cf, key):
        return next((k for k in cf if norm(k) == norm(key)), None)

    if op in ("rename_key", "delete_key"):
        key = (payload.get("key") or "").strip()
        new_key = (payload.get("new_key") or "").strip()
        if not key or (op == "rename_key" and not new_key):
            raise HTTPException(status_code=422, detail="key (and new_key) required")
        for it in db.get_library():
            if it.get("unresolved"):
                continue   # limbo tracks wait for manual resolution
            cf = it.get("custom_fields") or {}
            hit = key_of(cf, key)
            if hit is None:
                continue
            tags, seen = [], set()
            for k, v in cf.items():
                if k == hit:
                    if op == "delete_key":
                        continue
                    k = new_key
                if norm(k) in seen:   # rename collided with an existing key
                    continue
                seen.add(norm(k))
                tags.append({"key": k, "value": v})
            apply_metadata_edit(db.get_audio_detail(it["id"]), {"custom_tags": tags}, how="Batch Edit")
            affected.append(it["id"])

    elif op == "replace_value":
        field = (payload.get("field") or "").strip()
        match = (payload.get("match") or "").strip()
        replace = (payload.get("replace") or "").strip()
        if not field or not match:
            raise HTTPException(status_code=422, detail="field and match required")
        m = norm(match)
        list_fields = {"artist": "artists", "genre": "genres", "album": "albums"}
        # One value each: the whole value matches, case-insensitive.
        single_fields = {"title", "subtitle", "year"}
        if field == "title" and not replace:
            raise HTTPException(status_code=422, detail="A title cannot be empty.")
        for it in db.get_library():
            if it.get("unresolved"):
                continue   # limbo tracks wait for manual resolution
            patch = None
            if field in single_fields:
                if norm(str(it.get(field) or "")) == m:
                    patch = {field: replace or None}
            elif field in list_fields:
                if any(norm(v) == m for v in it.get(list_fields[field]) or []):
                    src = in_order(it, (read_sidecar(it["track_id"]) or {}).get("metadata") or {})[list_fields[field]]
                    new_list = []
                    for v in src:
                        v2 = replace if norm(v) == m else v
                        if v2 and norm(v2) not in {norm(x) for x in new_list}:
                            new_list.append(v2)
                    patch = {list_fields[field]: new_list}
            else:
                # Composer and custom keys hold values joined with the track's own separator.
                cf = it.get("custom_fields") or {}
                hit = key_of(cf, "Composer" if field.lower() == "composer" else field)
                if hit is not None:
                    toks = split_values(cf[hit], it.get("delimiter"))
                    if any(norm(t) == m for t in toks):
                        new_toks = []
                        for t in toks:
                            t2 = replace if norm(t) == m else t
                            if t2 and norm(t2) not in {norm(x) for x in new_toks}:
                                new_toks.append(t2)
                        tags = [{"key": k, "value": ((it.get("delimiter") or "|").join(new_toks) if k == hit else v)}
                                for k, v in cf.items()
                                if not (k == hit and not new_toks)]
                        patch = {"custom_tags": tags}
            if patch is not None:
                apply_metadata_edit(db.get_audio_detail(it["id"]), patch, how="Batch Edit")
                affected.append(it["id"])

    else:
        raise HTTPException(status_code=422,
                            detail="op must be rename_key|delete_key|replace_value")
    return {"affected": len(affected), "ids": affected}


@router.post("/library/{audio_id}/played")
def library_played(audio_id: int, payload: Optional[dict] = Body(None)):
    """Count one play (`at`: when, for one made while away) in the index and the sidecar. updated_at stays, since
    cover addresses are versioned by it."""
    _require_library()
    at = merge.utc((payload or {}).get("at"))
    if not accounts.is_primary():
        d = db.get_audio_detail(audio_id)
        if not d:
            raise HTTPException(status_code=404, detail="Track not found")
        return accounts.bump_play(d.get("track_id") or "", at)
    stats = db.bump_play(audio_id, at.strftime("%Y-%m-%d %H:%M:%S") if at else None)
    if not stats:
        raise HTTPException(status_code=404, detail="Track not found")
    with SIDECAR_LOCK:
        sidecar = read_sidecar(stats["track_id"])
        if sidecar is not None:
            sidecar["stats"] = {"play_count": stats["play_count"],
                                "last_played": stats["last_played"]}
            write_sidecar(stats["track_id"], sidecar)
    return {"play_count": stats["play_count"], "last_played": stats["last_played"]}


@router.patch("/library/{audio_id}/favorite")
def library_favorite(audio_id: int, payload: dict = Body(...)):
    """Set/unset favorite; mirrored into the sidecar like play stats. A change made while the server was away carries
    `at`; when the server's own last change of this track is later, it is ignored (the latest change wins)."""
    _require_library()
    fav = bool(payload.get("favorite"))
    at = payload.get("at")
    d = db.get_audio_detail(audio_id)
    if not d:
        raise HTTPException(status_code=404, detail="Track not found")
    tid = d.get("track_id") or ""
    if fav:
        not_set_aside(tid, at)
    if not accounts.is_primary():
        if merge.newer(accounts.favorite_at(tid), at):
            return {"favorite": tid in accounts.favorites(), "kept_server": True}
        accounts.set_favorite(tid, fav, at)
        return {"favorite": fav}
    if merge.newer((read_sidecar(tid) or {}).get("favorite_at"), at):
        return {"favorite": bool(d.get("favorite")), "kept_server": True}
    track_id = db.set_favorite(audio_id, fav)
    if not track_id:
        raise HTTPException(status_code=404, detail="Track not found")
    with SIDECAR_LOCK:
        sidecar = read_sidecar(track_id)
        if sidecar is not None:
            sidecar["favorite"] = fav
            sidecar["favorite_at"] = (merge.utc(at) or datetime.datetime.now(datetime.UTC)).isoformat()
            write_sidecar(track_id, sidecar)
    return {"favorite": fav}


def _baked(eff: dict) -> bool:
    """Whether the library file already carries effects or a cut (then it cannot stand in as the original)."""
    return bool(eff.get("fx") or eff.get("start_time") is not None or eff.get("end_time") is not None
                or eff.get("eq_preset") not in (None, "", "none", "flat") or eff.get("enhance_mode") not in (None, "", "none")
                or eff.get("trim_silence"))


def _keep_as_original(detail: dict) -> Optional[str]:
    """A track without an original whose file is unchanged: the file becomes its original, the first time effects or a
    cut need one. None when the file already carries effects."""
    track_id = detail.get("track_id") or detail["youtube_id"]
    eff = (read_sidecar(track_id) or {}).get("effects") or detail.get("effects") or {}
    src = _abs(detail["rel_path"])
    if _baked(eff) or not src or not os.path.exists(src):
        return None
    os.makedirs(ORIGINALS_DIR, exist_ok=True)
    dest = os.path.join(ORIGINALS_DIR, detail["youtube_id"] + os.path.splitext(src)[1].lower())
    shutil.copyfile(src, dest + ".part")
    os.replace(dest + ".part", dest)
    return dest


@router.post("/library/{audio_id}/edit-source")
def library_edit_source(audio_id: int):
    """Import's edit mode: the track's original into the work cache under its source id, plus what the form needs
    (length, format, saved cut). Without an original the library file itself: details and listening only."""
    import hashlib
    from ..config import CACHE_DIR, ensure_cache_dirs
    from ..render import find_cache_file, probe_audio
    _require_library()
    detail = db.get_audio_detail(audio_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Track not found")
    video_id = detail["youtube_id"]
    track_id = detail.get("track_id") or video_id
    original = find_original(ORIGINALS_DIR, video_id)
    source = original or _abs(detail["rel_path"])
    if not source or not os.path.exists(source):
        raise HTTPException(status_code=404, detail="The track's file is missing.")
    sid = video_id if original else "ed" + hashlib.sha1(track_id.encode()).hexdigest()[:12]
    ensure_cache_dirs()
    cached = find_cache_file(CACHE_DIR, sid)
    if not cached:
        cached = os.path.join(CACHE_DIR, sid + os.path.splitext(source)[1])
        tmp = own_tmp(cached)
        shutil.copyfile(source, tmp)
        os.replace(tmp, cached)
    eff = (read_sidecar(track_id) or {}).get("effects") or detail.get("effects") or {}
    return {
        # Without an original, an untouched file becomes its own original on the first effects save (_keep_as_original).
        "keeps_original": not original and not _baked(eff),
        "video_id": sid,
        "is_upload": True,
        "title": detail.get("title") or "",
        "duration": get_audio_duration(cached),
        "lossless": probe_audio(cached).get("lossless", False),
        "src_ext": os.path.splitext(cached)[1].lstrip("."),
        "thumbnail": None,
        "has_original": bool(original) or not _baked(eff),
        "start_time": eff.get("start_time"),
        "end_time": eff.get("end_time"),
    }


@router.post("/library/{audio_id}/reprocess")
def library_reprocess(audio_id: int, payload: dict = Body(...)):
    """Rebuild the file from its archived original with new effects, keeping its details. Needs the original."""
    _require_library()
    detail = db.get_audio_detail(audio_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Track not found")

    video_id = detail["youtube_id"]
    track_id = detail.get("track_id") or video_id
    # Details still waiting to be written may rename the file: they go into it first.
    sync_pending_file(track_id)
    detail = db.get_audio_detail(audio_id) or detail
    original_path = find_original(ORIGINALS_DIR, video_id) or _keep_as_original(detail)
    if not original_path:
        raise HTTPException(status_code=409,
                            detail="No archived original — cannot reprocess this track.")

    sidecar = read_sidecar(track_id) or {}
    prev_eff = sidecar.get("effects", detail.get("effects", {})) or {}
    # New effect values over the stored ones; a new cut is rendered in place, so the track keeps its id.
    # Every value is checked for kind and range first.
    effects = merge_effects(prev_eff, {k: v for k, v in payload.items() if k != "fx"})

    meta = sidecar.get("metadata", {})
    delimiter = meta.get("delimiter", "|")
    artists = meta.get("artists", detail.get("artists", []))
    genres = meta.get("genres", detail.get("genres", []))
    custom_tags = meta.get("custom_tags",
                           [{"key": k, "value": v} for k, v in detail.get("custom_fields", {}).items()])
    composer = next((t.get("value") for t in custom_tags
                     if t.get("key", "").lower() == "composer"), meta.get("composer"))

    user_metadata = {"delimiter": delimiter}
    if meta.get("title") or detail.get("title"):
        user_metadata["title"] = meta.get("title") or detail.get("title")
    if artists: user_metadata["artist"] = delimiter.join(artists)
    albums = meta.get("albums") or detail.get("albums") or [a for a in (meta.get("album") or detail.get("album"),) if a]
    if albums: user_metadata["album"] = delimiter.join(albums)  # the first is the album, all go into ALBUMS
    if genres: user_metadata["genre"] = delimiter.join(genres)
    if meta.get("year") or detail.get("year"):
        user_metadata["year"] = meta.get("year") or detail.get("year")
    if composer: user_metadata["composer"] = composer
    if meta.get("subtitle") or detail.get("subtitle"): user_metadata["subtitle"] = meta.get("subtitle") or detail.get("subtitle")
    if custom_tags: user_metadata["custom_tags"] = custom_tags

    # The effects card's full set (the same Fx JSON as /save): stored like /save stores it.
    fx_obj = None
    if payload.get("fx") is not None:
        from ..fx_chain import Fx
        try:
            raw = payload["fx"]
            fx_obj = Fx.from_json(raw if isinstance(raw, str) else json.dumps(raw))
        except (ValueError, TypeError) as e:
            log.warning("reprocess: bad effect settings: %s", e)
            raise HTTPException(status_code=400, detail="These effect settings are not valid.")
        effects["fx"] = {**fx_obj.render_dict(), "fade_in": fx_obj.fade_in, "fade_out": fx_obj.fade_out}
        effects["original"] = fx_obj.original

    def place(tmp: str) -> None:
        """The new file into the library, with the track's record as it is now: an edit made meanwhile stays."""
        with SIDECAR_LOCK:
            now = read_sidecar(track_id) or sidecar
            rel = now.get("rel_path") or detail["rel_path"]
            os.replace(tmp, _abs(rel))
            for k, v in (("youtube_id", video_id), ("track_id", track_id), ("rel_path", rel)):
                now.setdefault(k, v)
            edited = (now.get("metadata") or {}) != meta
            now.setdefault("metadata", {"title": detail.get("title"), "subtitle": detail.get("subtitle"), "album": detail.get("album"),
                                        "albums": albums, "year": detail.get("year"), "artists": artists, "genres": genres,
                                        "delimiter": delimiter, "custom_tags": custom_tags})
            now["effects"] = effects
            history.note(now, history.sound_changes(prev_eff, effects), accounts.me(), same_save=True)
            now["duration"] = get_audio_duration(_abs(rel)) or now.get("duration")
            if edited:
                now["file_pending"] = True  # the file has the details from before that edit
            library_files.note(now)
            now.pop("audio_at", None)  # new audio: its copies are remade
            now["updated_at"] = datetime.datetime.now().isoformat()
            write_sidecar(track_id, now)
            db.upsert_from_sidecar(now, f"{track_id}.json")
        if now.get("file_pending"):
            writeback.defer_job(track_id)
        compact.kick()

    try:
        reprocess_from_original(
            original_path, _abs(detail["rel_path"]), source_url=sidecar.get("source_url", ""),
            effects=effects, user_metadata=user_metadata, fx=fx_obj, place=place,
        )
    except Exception as e:
        log.warning("reprocess failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail="Applying the effects failed.")
    return db.get_audio_detail(audio_id)


@router.post("/library/write-now")
def library_write_now():
    """Write every waiting library change to the music disk now (writeback.py)."""
    _require_library()
    return {"written": writeback.flush(), "waiting": writeback.waiting()}


@router.delete("/library/{audio_id}")
def library_delete(audio_id: int):
    """Delete a track: it goes to the Trash for 30 days (trash.py), restorable from there."""
    _require_library()
    try:
        return {"deleted": True, "trashed": trash.trash(audio_id)}
    except trash.TrashError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/library/{audio_id}/cover")
def library_cover(audio_id: int, s: Optional[int] = Query(None)):
    """Serve a track's embedded front cover (for the library list/editor). `s`: a small copy at about that size,
    made once and kept on the cache SSD (lists and cards; the music disk is read only the first time)."""
    _require_library()
    detail = db.get_audio_detail(audio_id)
    if not detail or not detail.get("rel_path"):
        raise HTTPException(status_code=404, detail="Track not found")
    if not os.path.exists(_abs(detail["rel_path"])) and covers.known_hash(detail.get("track_id") or "", detail.get("updated_at") or "") is None:
        raise HTTPException(status_code=404, detail="The track's file is missing.")  # not "it has none": it may come back
    # Each picture is kept once (covers.py): the music disk is read once per picture version, not per track.
    h = covers.hash_for(detail.get("track_id") or str(audio_id), detail.get("updated_at") or "",
                        lambda: (read_cover(_abs(detail["rel_path"])) or (None,))[0])
    if not h:
        raise HTTPException(status_code=404, detail="No cover")
    size = covers.snap(s)
    if size:
        data = covers.sized_hash(h, size)
        if not data:
            raise HTTPException(status_code=404, detail="No cover")
        return Response(content=data, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=604800"})
    data, mime = covers.original(h) or (None, None)
    if not data:
        raise HTTPException(status_code=404, detail="No cover")
    return Response(content=data, media_type=mime,
                    headers={"Cache-Control": "private, max-age=604800"})


@router.post("/library/rewrite-separator")
def library_rewrite_separator(dry_run: bool = Query(False)):
    """Write every track again with the library's Tag Separator (Settings). `dry_run`: only count
    the tracks saved with another one. The files follow in the batched library writes."""
    _require_library()
    from .. import settings
    from ..store import separator_rewrites
    return {"tracks": separator_rewrites(settings.tag_separator(), apply=not dry_run)}


@router.get("/covers/{h}")
def cover_by_hash(h: str, s: Optional[int] = Query(None)):
    """A track picture by its hash (`cover_hash` in /library), shared by every track that uses it. The address never
    changes its picture, so it is cached for a year."""
    size = covers.snap(s)
    data, mime = (covers.sized_hash(h, size), "image/jpeg") if size else (covers.shown(h) or (None, None))
    if not data:
        raise HTTPException(status_code=404, detail="No cover")
    return Response(content=data, media_type=mime, headers={"Cache-Control": "private, max-age=31536000, immutable"})


@router.get("/library/{audio_id}/envelope")
def library_envelope(audio_id: int, spectrum: int = Query(0)):
    """The music analysis for the backdrops (envelope.py; `spectrum=1` adds the 48-point spectrum), versioned by the
    audio and read from the Compact or hot copy when there is one."""
    _require_library()
    detail = db.get_audio_detail(audio_id)
    if not detail or not detail.get("rel_path"):
        raise HTTPException(status_code=404, detail="Track not found")
    path = _abs(detail["rel_path"])
    tid = detail.get("track_id") or ""
    sources = [compact.ready(tid, compact.version(detail)), os.path.join(HOT_DIR, tid + os.path.splitext(path)[1]) if tid else None, path]
    data = envelope.get(tid, compact.version(detail), sources, spectrum=bool(spectrum))
    if data is None:
        raise HTTPException(status_code=404, detail="No envelope")
    return Response(content=json.dumps(data, separators=(",", ":")), media_type="application/json",
                    headers={"Cache-Control": "private, max-age=604800"})


@router.get("/library/{audio_id}/audio")
def library_audio(audio_id: int, request: Request, q: Optional[str] = Query(None), t: Optional[str] = Query(None)):
    """A saved track's audio, seekable, with the media type from its extension. `q=compact` serves the Opus copy when
    ready (`X-Ametone-Quality` says which); `t`, the track_id, decides when the numeric id is an older one."""
    _require_library()
    detail = db.get_audio_detail(db.id_for(audio_id, t))
    if not detail or not detail.get("rel_path"):
        raise HTTPException(status_code=404, detail="Track not found")
    if q == "compact":
        small = compact.ready(detail.get("track_id"), compact.version(detail))
        if small:
            _note_served(detail, "compact", small, request, original=_abs(detail["rel_path"]))
            return FileResponse(small, media_type=compact.MIME, headers={"X-Ametone-Quality": "compact"})
        compact.kick()
    path = _abs(detail["rel_path"])
    library_files.played(detail)
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail=folder.SAYS if folder.away() else "This track's file is not found.")
    # Prefer a fresh SSD hot-tier copy so playback leaves the HDD idle.
    hot = os.path.join(HOT_DIR, (detail.get("track_id") or "") + os.path.splitext(path)[1])
    try:
        if (detail.get("track_id") and os.path.exists(hot)
                and os.path.getsize(hot) == os.path.getsize(path)
                and os.path.getmtime(hot) >= os.path.getmtime(path)):
            path = hot
    except OSError:
        pass
    mime = {"flac": "audio/flac", "wav": "audio/wav", "mp3": "audio/mpeg"}.get(
        os.path.splitext(path)[1].lower().lstrip("."), "audio/mpeg")
    _note_served(detail, "ssd" if path.startswith(HOT_DIR) else "hdd", path, request)
    return FileResponse(path, media_type=mime, headers={"X-Ametone-Quality": "original"})
