"""The library on disk: track identity, sidecars (the truth), playlists and facet covers, saving and editing tracks, the disposable DB index and its healing, discovery of unindexed files."""
import datetime
import glob
import hashlib
import json
import os
import re
import threading
from fastapi import HTTPException, Request
from typing import Optional
from . import file_tags, folder, library_files, writeback
from . import accounts, compact, covers, history, merge, stats
from . import sources
from .render import get_audio_duration, read_cover, retag_mp3_in_place
from .config import BROWSER_DOWNLOAD_MODE, DB_PATH, DOWNLOAD_DIR, FACETS_DIR, META_DIR, ORIGINALS_DIR, PLAYLISTS_DIR, db, ensure_cache_dirs, log
from .jobs import ALLOWED_UPLOAD_EXTS


def cleanup_stale_sidecars():
    """Remove archived originals no track uses. A track whose file is missing keeps its record, its playlist places and its
    original (LIB-59)."""
    if BROWSER_DOWNLOAD_MODE or folder.away():
        return
    writeback.flush()  # it reads the folder directly
    # The ids of every track's source. Sidecar filenames are track_ids, which do not always equal them.
    live_video_ids = set()
    for path in glob.glob(os.path.join(META_DIR, "*.json")):
        base = os.path.splitext(os.path.basename(path))[0]
        try:
            with open(path) as f:
                live_video_ids.add(json.load(f).get("youtube_id") or base)
        except Exception:
            return  # an unreadable record may be the one that uses an original: nothing is deleted this time
    if not live_video_ids:
        return  # no records at all: not a reason to delete every original
    for fname in os.listdir(ORIGINALS_DIR):
        vid = os.path.splitext(fname)[0]
        if vid not in live_video_ids:
            try:
                os.remove(os.path.join(ORIGINALS_DIR, fname))
            except OSError:
                pass
    # Index rows without a sidecar go in the rebuild that follows (database.rebuild_from_sidecars).


def _local_id(rel_path: str) -> str:
    """The id of a file taken in as it is: by its place. A track that came from this place and is elsewhere now (moved,
    or in the Trash) keeps its id and its record, so a new file here gets another one."""
    n = 0
    while True:
        tid = "loc" + hashlib.sha1(f"{rel_path}{chr(0) + str(n) if n else ''}".encode("utf-8")).hexdigest()[:12]
        had = read_sidecar(tid)
        if not had or (not had.get("trashed") and os.path.normpath(had.get("rel_path") or "") == os.path.normpath(rel_path)
                       and not library_files.reserved(_abs(rel_path))):
            return tid
        n += 1


def name_title(path: str) -> str:
    """The title of a track without one: its file's name, whole, without the extension."""
    return os.path.splitext(os.path.basename(path))[0].strip()


def adopt_file(abs_path: str, rel_path: str, later: bool = False, name: str = "") -> str:
    """A sidecar for an audio file without one, filled from its own tags. It is a library track like any other;
    only `later` (Review Later) puts it in Unresolved. `name`: the file's own name before it was cleaned. The id comes from the path, so finding it again updates it."""
    from .render import read_audio_tags
    track_id = _local_id(rel_path)
    try:
        tags = read_audio_tags(abs_path) or {}
    except Exception:
        tags = {}
    now = datetime.datetime.now().isoformat()
    try:
        created = datetime.datetime.fromtimestamp(os.path.getmtime(abs_path)).isoformat()
    except OSError:
        created = now
    prev = read_sidecar(track_id) or {}
    artists = split_multi(tags.get("artist"))
    custom = []
    if tags.get("albumartist") and tags["albumartist"] != (artists[0] if artists else None):
        custom.append({"key": "Album Artist", "value": tags["albumartist"]})
    if tags.get("tracknumber"):
        custom.append({"key": "Track", "value": str(tags["tracknumber"])})
    if tags.get("discnumber"):
        custom.append({"key": "Disc", "value": str(tags["discnumber"])})
    sidecar = {
        "schema_version": 2,
        "track_id": track_id,
        "youtube_id": track_id,   # no known source; the local id doubles as one
        "source_url": f"file:{rel_path}",
        "rel_path": rel_path,
        "filename": os.path.basename(abs_path),
        "original_rel": None,
        "duration": get_audio_duration(abs_path),
        "effects": {},
        "metadata": {
            "title": (tags.get("title") or "").strip() or name_title(name or abs_path),
            "album": tags.get("album"),
            "albums": [tags["album"]] if tags.get("album") else [],
            "year": tags.get("year"),
            "composer": tags.get("composer"),
            "subtitle": tags.get("subtitle"),
            "artists": artists,
            "genres": split_multi(tags.get("genre")),
            "delimiter": "|",
            "custom_tags": custom,
        },
        "stats": prev.get("stats") or {"play_count": 0, "last_played": None},
        "favorite": bool(prev.get("favorite", False)),
        "unresolved": bool(prev.get("unresolved")) or later,
        "created_at": prev.get("created_at") or created,
        "updated_at": now,
    }
    library_files.note(sidecar, own=False)  # taken in as it is: nothing is written into it
    write_sidecar(track_id, sidecar)
    return track_id


def resolve_tracks(audio_ids, back: bool = False) -> list:
    """Take tracks out of Unresolved as they are, or with `back` put them there: only the flag changes (no tag, no file).
    Returns the ids that changed."""
    done = []
    for audio_id in audio_ids:
        detail = db.get_audio_detail(audio_id)
        if not detail or bool(detail.get("unresolved")) == back:
            continue
        track_id = detail.get("track_id") or detail["youtube_id"]
        with SIDECAR_LOCK:
            sidecar = read_sidecar(track_id)
            if not sidecar:
                continue
            if back:
                sidecar["unresolved"] = True
            else:
                sidecar.pop("unresolved", None)
            write_sidecar(track_id, sidecar)
        db.upsert_from_sidecar(sidecar, f"{track_id}.json")
        done.append(audio_id)
    if done:
        from . import compact
        compact.kick()
    return done


def not_set_aside(track_id: str, at: Optional[str] = None) -> None:
    """Refuse a new Favorite, list entry or share of a track in Unresolved. `at`: one made earlier on a device that was
    away is taken."""
    when = merge.utc(at) if at else None
    if when and datetime.datetime.now(datetime.UTC) - when > datetime.timedelta(minutes=1):
        return
    if (read_sidecar(track_id) or {}).get("unresolved"):
        raise HTTPException(status_code=409, detail="This track is in Unresolved. Resolve it first.")


def _name_untitled() -> None:
    """Tracks taken in without a title get their file's name."""
    for it in db.get_library():
        if it.get("title") or not it.get("rel_path"):
            continue
        track_id = it.get("track_id") or it["youtube_id"]
        with SIDECAR_LOCK:
            sc = read_sidecar(track_id)
            if not sc or (sc.get("metadata") or {}).get("title"):
                continue
            sc["metadata"] = {**(sc.get("metadata") or {}), "title": name_title(it["rel_path"])}
            write_sidecar(track_id, sc)
        db.upsert_from_sidecar(sc, f"{track_id}.json")


def discover_unindexed(recursive: bool = False) -> int:
    """Adopt audio files in the library that no sidecar names, as new tracks; nothing on disk is moved or changed.
    Only on request (Look for New Files): the top folder by default, subfolders with `recursive`."""
    writeback.flush()
    if BROWSER_DOWNLOAD_MODE:
        return 0
    library_files.look()  # first the tracks' own files: moved ones are linked, not taken in again
    referenced = set()
    lost = {r["track_id"] for r in db.track_files() if r["missing"]}  # another file may be in their place now
    for path in glob.glob(os.path.join(META_DIR, "*.json")):
        try:
            with open(path) as f:
                rel = json.load(f).get("rel_path")
            if rel and os.path.splitext(os.path.basename(path))[0] not in lost:
                referenced.add(os.path.normpath(rel))
        except Exception:
            pass
    from . import dupes
    index = dupes.Index()  # an exact copy of a track already in the library is left alone
    _name_untitled()
    count = copies = 0
    for root, dirs, files in os.walk(DOWNLOAD_DIR):
        # Hidden folders (the .ametone data folder: archive, sidecars, covers) hold no library audio.
        dirs[:] = [d for d in dirs if not d.startswith(".")] if recursive else []
        for fname in files:
            if os.path.splitext(fname)[1].lower().lstrip(".") not in ALLOWED_UPLOAD_EXTS:
                continue
            abs_path = os.path.join(root, fname)
            rel = os.path.normpath(os.path.relpath(abs_path, DOWNLOAD_DIR))
            if rel in referenced:
                continue
            # A link to a file outside the library is not taken in (it would be served from wherever it points).
            if os.path.islink(abs_path) and os.path.commonpath([os.path.realpath(abs_path), os.path.realpath(DOWNLOAD_DIR)]) != os.path.realpath(DOWNLOAD_DIR):
                continue
            try:
                if index.find(abs_path):
                    copies += 1
                    continue
            except OSError:
                continue
            try:
                track_id = adopt_file(abs_path, rel)
                db.upsert_from_sidecar(read_sidecar(track_id), f"{track_id}.json")
                index.add(abs_path, {"track_id": track_id})
                count += 1
            except Exception as e:
                log.warning("discovery: failed to adopt %s: %s", rel, e)
    if count:
        log.info("Discovery: adopted %d unindexed file(s).", count)
    if copies:
        log.info("Discovery: left %d exact copies of library tracks alone.", copies)
    return count


_DB_LOCK = threading.Lock()


_db_ident = None


def _db_stat_ident():
    try:
        st = os.stat(DB_PATH)
        return (st.st_dev, st.st_ino)
    except OSError:
        return None


def remember_db_ident():
    """After a rebuild: the DB file now on disk is the one in use."""
    global _db_ident
    _db_ident = _db_stat_ident()


def heal_db_if_needed(force: bool = False):
    """Rebuild the disposable DB index from sidecars if the file vanished or was replaced."""
    global _db_ident
    if BROWSER_DOWNLOAD_MODE or folder.away(look=False):
        return
    if not force and _db_ident is not None and _db_stat_ident() == _db_ident:
        return
    with _DB_LOCK:
        if not force and _db_ident is not None and _db_stat_ident() == _db_ident:
            return  # another thread already healed
        ensure_cache_dirs()
        db.init_db()
        writeback.flush()
        n = db.rebuild_from_sidecars(META_DIR, DOWNLOAD_DIR)
        db.rebuild_playlists_from_sidecars(PLAYLISTS_DIR)
        _db_ident = _db_stat_ident()
        log.warning("cache DB vanished; rebuilt %d tracks from sidecars", n)


def get_unique_path(directory: str, filename: str) -> str:
    """A free path in `directory` for `filename`, with _copy1, _copy2 ... when it is taken (also by a lost track)."""
    base, ext = os.path.splitext(filename)
    path = os.path.join(directory, filename)
    counter = 1
    while os.path.exists(path) or library_files.reserved(path):
        path = os.path.join(directory, f"{base}_copy{counter}{ext}")
        counter += 1
    return path


def sanitize(s: str) -> str:
    return "".join(c for c in (s or "") if c.isalnum() or c in "._- ,'&").strip()


def split_multi(value: Optional[str], delimiter: str = "|") -> list:
    """Split a delimiter-joined tag string into a clean list."""
    if not value:
        return []
    return [v.strip() for v in value.split(delimiter) if v.strip()]


def build_filename(title, album, artist, composer, delimiter="|", ext="mp3", subtitle=None) -> str:
    """The library file name: "Title - Subtitle (Album) - Artist (Composer).<ext>", the subtitle only when set.
    Used by saving and editing alike, so a rename matches a save."""
    title = sanitize(title) or "audio"
    artist = sanitize(artist.replace(delimiter, ', ')) if artist else None
    album = sanitize(album) if album else None
    composer = sanitize(composer) if composer else None
    subtitle = sanitize(subtitle) if subtitle else None
    if subtitle:
        title = f"{title} - {subtitle}"

    parts = [title]
    if album:
        parts[0] = f"{title} ({album})"
    if artist or composer:
        right = artist or ''
        if composer:
            right = f"{right} ({composer})" if right else composer
        parts.append(right)
    return " - ".join(parts) + "." + ext.lstrip(".")


def save_filename_base(video_id: str, is_upload: bool, url: Optional[str],
                       custom_filename: Optional[str], meta_title: Optional[str],
                       meta_album_first: Optional[str], meta_artist: Optional[str],
                       composer: Optional[str], delimiter: str, subtitle: Optional[str] = None) -> str:
    """The file name a save makes, without extension: for /save, /save/peek's overwrite warning and the track id."""
    if custom_filename and custom_filename.strip():
        return sanitize(custom_filename) or "audio"
    title_for_name = meta_title
    if not title_for_name:
        title_for_name = sources.info(url).get('title', video_id) if not is_upload else video_id
    return os.path.splitext(build_filename(title_for_name, meta_album_first,
                                           meta_artist, composer, delimiter, subtitle=subtitle))[0]


def _segment_key(start_time: Optional[float], end_time: Optional[float]) -> str:
    if start_time is None and end_time is None:
        return ""
    return "%s-%s" % ("" if start_time is None else round(float(start_time), 3),
                      "" if end_time is None else round(float(end_time), 3))


def track_id_for(video_id: str, start_time: Optional[float] = None,
                 end_time: Optional[float] = None) -> str:
    """The older track id (source and cut only), still accepted for tracks saved before names were part of it."""
    seg = _segment_key(start_time, end_time)
    if not seg:
        return video_id
    return f"{video_id}__{hashlib.sha1(seg.encode()).hexdigest()[:8]}"


def resolve_track_id(video_id: str, start_time: Optional[float],
                     end_time: Optional[float], filename_base: str) -> str:
    """Track id: source item, cut and name. The same name updates the track in place, another name makes a sibling
    sharing one original. A track saved under the older id keeps it while its file name matches."""
    name = (filename_base or "").strip().casefold()
    key = f"{_segment_key(start_time, end_time)}|{name}"
    new_id = f"{video_id}__{hashlib.sha1(key.encode()).hexdigest()[:8]}"
    if read_sidecar(new_id) is not None:
        return new_id
    legacy = track_id_for(video_id, start_time, end_time)
    sc = read_sidecar(legacy)
    if sc is not None:
        stored = os.path.splitext(sc.get("filename") or "")[0]
        if stored.strip().casefold() == name:
            return legacy
    return new_id


# One sidecar change at a time (plays, Favorites), so two requests on the same track cannot lose one another's.
SIDECAR_LOCK = threading.Lock()


def sidecar_path_for(track_id: str) -> str:
    return os.path.join(META_DIR, f"{track_id}.json")


def write_sidecar(track_id: str, data: dict):
    """Write the per-track sidecar JSON (batched: writeback.py)."""
    writeback.write_json(sidecar_path_for(track_id), data)


def read_sidecar(track_id: str) -> Optional[dict]:
    path = sidecar_path_for(track_id)
    try:
        text = writeback.read_text(path)
        return json.loads(text) if text is not None else None
    except folder.FolderAway:
        raise  # never "no record": the next save would replace it
    except Exception as e:
        log.warning("Failed to read sidecar %s: %s", path, e)
        return None


def playlist_sidecar_path(pid: str) -> str:
    return os.path.join(PLAYLISTS_DIR, f"{pid}.json")


FACET_FIELDS = ("album", "artist", "genre", "year")


# Custom metadata keys can be pinned as browse facets; their covers live in
# a directory named after the key, so the name must stay path-safe.
_FACET_NAME_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9 _.\-]{0,39}$")


def _facet_slug(value: str) -> str:
    import hashlib
    base = re.sub(r"[^a-z0-9]+", "-", (value or "").lower()).strip("-") or "x"
    return f"{base[:60]}-{hashlib.md5(value.encode('utf-8')).hexdigest()[:6]}"


def _facet_dir(field: str) -> str:
    if field not in FACET_FIELDS and not _FACET_NAME_RE.fullmatch(field):
        raise HTTPException(status_code=422, detail="invalid facet field name")
    d = os.path.join(FACETS_DIR, field)
    if not os.path.isdir(d):
        if folder.away():
            raise folder.FolderAway()  # nothing is made in an absent drive's place
        os.makedirs(d, exist_ok=True)
    return d


def _facet_index_read(field: str) -> dict:
    return writeback.read_json(os.path.join(_facet_dir(field), "index.json")) or {}


def _facet_index_write(field: str, index: dict):
    writeback.write_json(os.path.join(_facet_dir(field), "index.json"), index)


def save_facet_cover(field: str, value: str, jpeg_bytes: bytes):
    """Write a facet cover image + register it in the field's index."""
    slug = _facet_slug(value)
    writeback.write_bytes(os.path.join(_facet_dir(field), f"{slug}.jpg"), jpeg_bytes)  # batched (spec SRV-06)
    idx = _facet_index_read(field)
    idx[slug] = value
    _facet_index_write(field, idx)


_kept_lock = threading.Lock()


def _kept_path() -> str:
    return os.path.join(FACETS_DIR, "kept.json")


def kept_facets() -> list:
    """[{field, value}] of the Browse groups that stay without songs, in the order they were made."""
    from . import pins
    return pins.clean(writeback.read_json(_kept_path(), lambda d: isinstance(d, list)) or [], 2000)


def keep_facet(field: str, value: str, keep: bool) -> list:
    if folder.away():
        raise folder.FolderAway()
    with _kept_lock:
        items = [k for k in kept_facets() if (k["field"], k["value"]) != (field, value)]
        if keep:
            items.append({"field": field, "value": value})
        writeback.write_json(_kept_path(), items, indent=1)
    return items


def facet_cover_path(field: str, value: str) -> str:
    return os.path.join(_facet_dir(field), f"{_facet_slug(value)}.jpg")


def playlist_cover_path(pid: str) -> str:
    return os.path.join(PLAYLISTS_DIR, f"{pid}.jpg")


def write_playlist_sidecar(pid: str, data: dict):
    writeback.write_json(playlist_sidecar_path(pid), data)


def read_playlist_sidecar(pid: str) -> Optional[dict]:
    path = playlist_sidecar_path(pid)
    try:
        text = writeback.read_text(path)
        return json.loads(text) if text is not None else None
    except folder.FolderAway:
        raise
    except Exception as e:
        log.warning("Failed to read playlist sidecar %s: %s", path, e)
        return None


def has_whole(video_id: str, item_duration: Optional[float] = None) -> bool:
    """The library holds this source item whole, not only a cut of it (older tracks without `cut`: by length)."""
    for track_id, duration in db.tracks_for_video(video_id):
        sc = read_sidecar(track_id) or {}
        if sc.get("trashed"):
            continue
        if "cut" in sc:
            if not sc["cut"]:
                return True
        elif not item_duration or (duration or 0) >= item_duration - 10:
            return True
    return False


def record_saved_track(*, video_id: str, url: Optional[str], start_time, end_time, filename_base: str,
                       final_path: str, original_dest: Optional[str], effects: dict, meta: dict) -> tuple:
    """Write the sidecar and index a saved track (its file is at `final_path`), for /save and /library/upload.
    Returns (path, filename); a re-save replaces the old file. Failures are logged: the audio is saved either way."""
    final_filename = os.path.basename(final_path)
    filename_to_use = filename_base + os.path.splitext(final_path)[1]
    delimiter = meta.get("delimiter") or "|"
    custom_tags = meta.get("custom_tags") or []
    try:
        # Id from source, cut and name: the same name updates in place, another name is a sibling. The original stays
        # under the source item's id.
        track_id = resolve_track_id(video_id, start_time, end_time, filename_base)
        original_rel = (os.path.relpath(original_dest, DOWNLOAD_DIR)
                        if original_dest else None)
        duration = get_audio_duration(final_path)
        albums = split_multi(meta.get("album"), delimiter)
        meta_album_first = albums[0] if albums else None
        artists = split_multi(meta.get("artist"), delimiter)
        genres = split_multi(meta.get("genre"), delimiter)
        # A re-save keeps the track's plays, Favorite and date added.
        prev = read_sidecar(track_id) or {}
        stats = prev.get("stats") or {"play_count": 0, "last_played": None}
        favorite = bool(prev.get("favorite", False))
        created_at = prev.get("created_at") or datetime.datetime.now().isoformat()
        # A re-save replaces the audio: the old file goes, and the new one takes back the name without _copyN.
        prev_rel = prev.get("rel_path")
        if prev_rel and os.path.normpath(prev_rel) != \
                os.path.normpath(os.path.relpath(final_path, DOWNLOAD_DIR)):
            try:
                old_abs = os.path.join(DOWNLOAD_DIR, prev_rel)
                if os.path.exists(old_abs):
                    os.remove(old_abs)
                desired_abs = os.path.join(DOWNLOAD_DIR, filename_to_use)
                if final_path != desired_abs and not os.path.exists(desired_abs):
                    os.rename(final_path, desired_abs)
                    final_path = desired_abs
                    final_filename = filename_to_use
            except OSError as e:
                log.warning("re-save cleanup failed: %s", e)
        sidecar = {
            "schema_version": 2,
            "track_id": track_id,
            "youtube_id": video_id,
            "source_url": url or f"upload:{video_id}",
            "rel_path": os.path.relpath(final_path, DOWNLOAD_DIR),
            "filename": final_filename,
            "original_rel": original_rel,
            "cut": [start_time, end_time] if start_time is not None or end_time is not None else None,
            "duration": duration,
            "effects": effects,
            "metadata": {
                "title": meta.get("title"), "subtitle": meta.get("subtitle") or None,
                "album": meta_album_first, "albums": albums,
                "year": meta.get("year"),
                "composer": meta.get("composer"), "artists": artists, "genres": genres,
                "delimiter": delimiter, "custom_tags": custom_tags,
            },
            "stats": stats,
            "favorite": favorite,
            "created_at": created_at,
            "updated_at": datetime.datetime.now().isoformat(),
            **{k: prev[k] for k in ("favorite_at", "edited", "lost") if k in prev},
        }
        merge.stamp(sidecar, prev.get("metadata") or sidecar["metadata"], sidecar["metadata"], accounts.me())
        library_files.note(sidecar)
        # Review Later (several plugin results at once): into Unresolved, the review-later inbox.
        later = bool(meta.get("later"))
        if later:
            sidecar["unresolved"] = True
        write_sidecar(track_id, sidecar)

        db.upsert_audio(
            updated_at=sidecar["updated_at"],
            track_id=track_id,
            youtube_id=video_id, title=meta.get("title"), subtitle=meta.get("subtitle") or None,
            album=meta_album_first, year=meta.get("year"), duration=duration,
            rel_path=sidecar["rel_path"], filename=final_filename,
            sidecar_path=f"{track_id}.json", effects=effects,
            artists=artists, genres=genres, albums=albums,
            custom_fields={t["key"]: t.get("value")
                           for t in custom_tags if t.get("key")},
            play_count=stats.get("play_count", 0),
            last_played=stats.get("last_played"),
            favorite=favorite,
            created_at=created_at.replace("T", " ")[:19],
            unresolved=True if later else None, delimiter=delimiter,
        )
        db.set_missing([track_id], False)
    except Exception as e:
        log.warning("Failed to archive/index metadata: %s", e)
    compact.kick()
    return final_path, final_filename


def _require_library():
    if BROWSER_DOWNLOAD_MODE:
        raise HTTPException(status_code=404,
                            detail="Library is only available in save-directory mode.")


def _abs(rel_path: str) -> str:
    return os.path.join(DOWNLOAD_DIR, rel_path)


def in_order(detail: dict, meta: dict) -> dict:
    """A track from the index with its artists, genres and albums in the record's order: the index keeps them sorted."""
    out = dict(detail)
    for k in ("artists", "genres", "albums"):
        at = {str(v).strip().lower(): n for n, v in reversed(list(enumerate(meta.get(k) or [])))}
        out[k] = sorted(detail.get(k) or [], key=lambda v: at.get(str(v).strip().lower(), len(at)))
    return out


def apply_metadata_edit(detail: dict, payload: dict, keep_time: bool = False, notes: Optional[dict] = None, how: str = "") -> dict:
    """One track's details edit, for PATCH and batch edits. `keep_time`: not the user's own edit, so Last Changed stays.
    `notes`: when each detail changed and which values lost, for an edit made while the server was away. `how`: named in
    the track's history in place of the person ("Batch Edit")."""
    audio_id = detail["id"]
    video_id = detail["youtube_id"]
    track_id = detail.get("track_id") or video_id
    sidecar = read_sidecar(track_id) or {}
    delimiter = payload.get("delimiter") or sidecar.get("metadata", {}).get("delimiter", "|")
    detail = in_order(detail, sidecar.get("metadata") or {})  # what this edit leaves alone keeps its order

    title = payload.get("title", detail.get("title"))
    subtitle = (payload.get("subtitle", detail.get("subtitle")) or "").strip() or None
    # Albums: prefer the multi-value list; fall back to the single `album`.
    albums = payload.get("albums")
    if albums is None:
        single = payload.get("album", detail.get("album"))
        albums = detail.get("albums") if "album" not in payload else ([single] if single else [])
    albums = [a for a in (albums or []) if str(a).strip()]
    album = albums[0] if albums else None
    year = payload.get("year", detail.get("year"))
    year = None if year is None else str(year)  # the index holds a number, the record text
    artists = payload.get("artists", detail.get("artists", []))
    genres = payload.get("genres", detail.get("genres", []))
    custom_tags = payload.get("custom_tags")
    if custom_tags is None:
        custom_tags = [{"key": k, "value": v} for k, v in detail.get("custom_fields", {}).items()]
    composer = next((t.get("value") for t in custom_tags
                     if t.get("key", "").lower() == "composer"), None)

    artist_str = delimiter.join(artists) if artists else None
    genre_str = delimiter.join(genres) if genres else None

    old_rel = detail.get("rel_path")
    meta = {"title": title, "subtitle": subtitle, "album": album, "albums": albums, "year": year, "composer": composer,
            "artists": artists, "genres": genres, "delimiter": delimiter, "custom_tags": custom_tags}
    eff = sidecar.get("effects", detail.get("effects", {})) or {}
    # A new cover is written at once (covers are read from the file); everything else waits for the next batch of
    # library writes (writeback.py), so a title change does not wake the music disk.
    here = bool(old_rel) and os.path.exists(_abs(old_rel))
    if not here and payload.get("thumbnail_base64"):
        raise HTTPException(status_code=409, detail="This track's file is not found, so its cover cannot be changed.")
    old_cover = covers.known_hash(track_id, detail.get("updated_at") or "") if payload.get("thumbnail_base64") else None
    later = bool(old_rel) and (not here or (not payload.get("thumbnail_base64") and writeback.delay_s() > 0))
    if later:
        new_rel, new_filename = old_rel, os.path.basename(old_rel)
        sidecar["file_pending"] = True
        if "wrote" not in sidecar:  # what the file holds until then, for a look at it meanwhile (library_files.py)
            was = file_tags.as_written(sidecar)
            if was:
                sidecar["wrote"] = {k: v for k, v in was.items() if v}
    else:
        new_rel, new_filename, tagged = _sync_file(old_rel, meta, eff, sidecar.get("source_url", ""), payload.get("thumbnail_base64"))
        sidecar.pop("file_pending", None)
        if here and not tagged:
            sidecar["file_pending"] = True  # the next batch of library writes tries again

    # Persist sidecar + DB.
    sidecar.setdefault("youtube_id", video_id)
    sidecar.setdefault("track_id", track_id)
    sidecar["rel_path"] = new_rel
    sidecar["filename"] = new_filename
    if not keep_time:
        old = sidecar.get("metadata") or {
            **{k: detail.get(k) for k in ("title", "subtitle", "artists", "albums", "genres", "year")},
            "custom_tags": [{"key": k, "value": v} for k, v in (detail.get("custom_fields") or {}).items()]}
        merge.stamp(sidecar, old, meta, accounts.me(), notes)
        what = history.changes(old, meta)
        if payload.get("thumbnail_base64"):
            what.insert(0, {"field": "cover", "old": old_cover or "", "new": ""})
        history.note(sidecar, what, accounts.me(), how, ((notes or {}).get("times") or {}).get("*"))
    sidecar["metadata"] = meta
    # The audio is unchanged: copies made from it (Compact, envelope, hot tier) keep their version (audio_at).
    sidecar.setdefault("audio_at", sidecar.get("updated_at") or detail.get("updated_at"))
    if not keep_time or not sidecar.get("updated_at"):
        sidecar["updated_at"] = datetime.datetime.now().isoformat()
    # Saving metadata is what "resolving" a discovered/imported track means.
    sidecar.pop("unresolved", None)
    if not later:
        library_files.note(sidecar)
    write_sidecar(track_id, sidecar)

    db.upsert_audio(
        updated_at=sidecar["updated_at"], audio_at=sidecar.get("audio_at"),
        track_id=track_id,
        youtube_id=video_id, title=title, subtitle=subtitle, album=album, year=year,
        duration=sidecar.get("duration", detail.get("duration")),
        rel_path=new_rel, filename=new_filename, sidecar_path=f"{track_id}.json",
        effects=eff, artists=artists, genres=genres, albums=albums,
        custom_fields={t["key"]: t.get("value") for t in custom_tags if t.get("key")},
        unresolved=False, delimiter=delimiter,
    )
    if later and here:
        writeback.defer_job(track_id)
    elif here:
        compact.kick()
    return db.get_audio_detail(audio_id)


def separator_rewrites(new: str, apply: bool) -> int:
    """Tracks saved with another tag separator than `new`; with `apply`, their tags are joined
    with `new` again and their files rewritten in the next batch of library writes."""
    n = 0
    for it in db.get_library():
        if it.get("unresolved"):
            continue
        tid = it.get("track_id") or it.get("youtube_id") or ""
        meta = (read_sidecar(tid) or {}).get("metadata") or {}
        old = meta.get("delimiter") or "|"
        if old == new:
            continue
        n += 1
        if apply:
            detail = db.get_audio_detail(it["id"])
            if not detail:
                continue
            tags = [{"key": k, "value": new.join(split_multi(str(v or ""), old))}
                    for k, v in (detail.get("custom_fields") or {}).items()]
            # The lists in the order the user gave them (the index keeps them sorted).
            keep = {k: meta[k] for k in ("artists", "genres", "albums") if isinstance(meta.get(k), list)}
            apply_metadata_edit(detail, {"delimiter": new, "custom_tags": tags, **keep}, keep_time=True)
    return n


def _sync_file(old_rel: Optional[str], meta: dict, eff: dict, source_url: str, thumbnail: Optional[str] = None) -> tuple:
    """Make the audio file match its metadata: rename it if the name-deriving fields changed (keeping its real
    extension), then rewrite its tags (the cover only when one is given). Returns (rel_path, filename, were the tags written)."""
    delimiter = meta.get("delimiter") or "|"
    artists, genres, albums = meta.get("artists") or [], meta.get("genres") or [], meta.get("albums") or []
    artist_str = delimiter.join(artists) if artists else None
    old_abs = _abs(old_rel) if old_rel else None
    new_filename = build_filename(meta.get("title"), meta.get("album"), artist_str, meta.get("composer"), delimiter,
                                  ext=os.path.splitext(old_rel or "")[1].lstrip(".") or "mp3", subtitle=meta.get("subtitle"))
    new_abs = old_abs
    if old_abs and os.path.basename(old_abs) != new_filename:
        new_abs = get_unique_path(os.path.dirname(old_abs), new_filename)  # in the folder it is in (LIB-60)
        try:
            os.rename(old_abs, new_abs)
        except Exception as e:
            log.warning("rename failed: %s", e, exc_info=True)
            raise HTTPException(status_code=500, detail="The server could not rename this track.")
    new_filename = os.path.basename(new_abs) if new_abs else new_filename
    new_rel = os.path.relpath(new_abs, DOWNLOAD_DIR) if new_abs else old_rel
    um = {"delimiter": delimiter}
    if meta.get("title"): um["title"] = meta["title"]
    if meta.get("subtitle"): um["subtitle"] = meta["subtitle"]
    if artist_str: um["artist"] = artist_str
    if albums: um["album"] = delimiter.join(albums)   # embedders split: first -> ALBUM, all -> ALBUMS
    if genres: um["genre"] = delimiter.join(genres)
    if meta.get("year"): um["year"] = meta["year"]
    if meta.get("composer"): um["composer"] = meta["composer"]
    if meta.get("custom_tags"): um["custom_tags"] = meta["custom_tags"]
    if thumbnail: um["thumbnail_base64"] = thumbnail
    tagged = False
    if new_abs and os.path.exists(new_abs):
        try:
            retag_mp3_in_place(
                new_abs, source_url=source_url, user_metadata=um,
                eq_preset=eff.get("eq_preset"), mbc_preset=eff.get("mbc_preset"),
                normalize=eff.get("normalize", False), normalize_i=eff.get("normalize_i", -16.0),
                enhance_mode=eff.get("enhance_mode"), trim_silence=eff.get("trim_silence", False),
                original=eff.get("original", False),
            )
            tagged = True
        except Exception as e:
            log.warning("re-tag failed: %s", e)
    return new_rel, new_filename, tagged


def write_missed_details() -> int:
    """MP3 and WAV files whose details never reached them: their record has the year as a number, which the tag writer
    refused. The record gets it as text and the file follows in the next batch of library writes."""
    n = 0
    for path in glob.glob(os.path.join(META_DIR, "*.json")):
        track_id = os.path.basename(path)[:-len(".json")]
        with SIDECAR_LOCK:
            sc = read_sidecar(track_id)
            meta = (sc or {}).get("metadata") or {}
            if not isinstance(meta.get("year"), int):
                continue
            meta["year"] = str(meta["year"])
            wanted = os.path.splitext(sc.get("rel_path") or "")[1].lower() in (".mp3", ".wav")
            if wanted:
                sc["file_pending"] = True
            write_sidecar(track_id, sc)
        if wanted:
            n += 1
            writeback.defer_job(track_id)
    return n


def sync_pending_file(track_id: str) -> None:
    """writeback job: bring one edited track's file in line with its sidecar (rename, tags), then the index."""
    with SIDECAR_LOCK:
        sc = read_sidecar(track_id)
        if not sc or sc.get("trashed"):
            return  # in the Trash: its file waits there as it is; Restore brings it in line (trash.restore)
        if not sc.get("file_pending") or not library_files.there(sc):
            return  # its file is not there: the edit follows when it is back (library_files._take)
        new_rel, new_filename, tagged = _sync_file(sc.get("rel_path"), sc.get("metadata") or {}, sc.get("effects") or {},
                                                   sc.get("source_url", ""))
        if tagged:
            sc.pop("file_pending")
        sc["rel_path"], sc["filename"] = new_rel, new_filename
        library_files.note(sc)
        write_sidecar(track_id, sc)
        db.upsert_from_sidecar(sc, f"{track_id}.json")
    compact.kick()


def _note_served(detail: dict, source: str, path: str, request: Request, original: Optional[str] = None) -> None:
    """Stats: where this play came from, bytes streamed, and what a Compact copy saved."""
    try:
        size = os.path.getsize(path)
        sent = stats.range_bytes(request.headers.get("range"), size)
        saved = 0
        if original and size:
            saved = int(sent * max(0.0, os.path.getsize(original) / size - 1))
        stats.note_served(detail.get("track_id") or "", source, sent, saved)
        if source == "hdd":
            writeback.disk_awake()  # the disk spins anyway: write what is waiting
    except OSError:
        pass


_cover_cache: dict = {}


def _has_cover(it: dict) -> bool:
    """Embedded cover art, cached per file version (the Stats tab's No cover list)."""
    key = (it.get("rel_path"), it.get("updated_at"))
    if key not in _cover_cache:
        try:
            _cover_cache[key] = bool(read_cover(_abs(it["rel_path"])))
        except Exception:
            _cover_cache[key] = False
    return _cover_cache[key]


def _save_playlist(pid, *, name, kind, filters, sort, track_ids, has_cover, position=None):
    """Write a playlist's sidecar and index row together. Its position stays unless given (a new one goes last);
    a new playlist belongs to this request's account."""
    from . import accounts
    existing = db.get_playlist(pid)
    owner = (existing or {}).get("owner") if existing else accounts.me()
    if position is None:
        position = existing["position"] if existing else len(db.list_playlists())
    data = {
        "id": pid, "name": name, "kind": kind,
        "filters": filters or [], "sort": sort or {},
        "track_ids": track_ids or [], "has_cover": bool(has_cover),
        "position": position, "owner": owner or "",
        "updated_at": datetime.datetime.now().isoformat(),
    }
    write_playlist_sidecar(pid, data)
    db.upsert_playlist(id=pid, name=name, kind=kind, filters=filters, sort=sort,
                       has_cover=has_cover, track_ids=track_ids, position=position, owner=owner or "")
    return data


writeback.set_job_runner(sync_pending_file)
