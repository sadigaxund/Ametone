"""Trash (docs/plan.md 24; owner 2026-12-07): a deleted track waits here for 30 days, restorable.

Deleting a track moves its audio file into `<library>/.ametone/trash/` (other players scanning the folder stop
showing it) and marks its sidecar `trashed` with where it was: its file's place, and its place in every playlist and
share link. The track leaves the index, so it is gone from Browse, playlists, smart playlists, share links and
search at once; plays and Favorite stay in the sidecar. Restore puts the file back and the track back in the same
playlists and links at the same positions. After DAYS, or Empty Trash, it goes for good (file, sidecar, and the
archived original when no other track uses it).

`.ametone/trash/index.json` lists what is in the Trash, so listing it never reads every sidecar from the music disk;
the sidecars stay the truth (rebuilt from them when the index is lost).
"""
import glob
import json
import os
import threading
import time
from typing import Optional

from . import folder, writeback
from .config import DOWNLOAD_DIR, META_DIR, ORIGINALS_DIR, db, log

DAYS = 30
_lock = threading.Lock()


class TrashError(ValueError):
    pass


def _dir() -> str:
    return os.path.join(DOWNLOAD_DIR, ".ametone", "trash")


def _index_path() -> str:
    return os.path.join(_dir(), "index.json")


def _read_index() -> dict:
    text = writeback.read_text(_index_path())
    if text is None:
        return _rebuild_index()
    try:
        return json.loads(text)
    except ValueError:
        return _rebuild_index()


def _rebuild_index() -> dict:
    writeback.flush()
    idx = {}
    for path in glob.glob(os.path.join(META_DIR, "*.json")):
        try:
            with open(path, encoding="utf-8") as fh:
                sc = json.load(fh)
        except (OSError, ValueError):
            continue
        if sc.get("trashed"):
            idx[sc.get("track_id") or os.path.splitext(os.path.basename(path))[0]] = _entry(sc)
    writeback.write_json(_index_path(), idx)
    return idx


def _entry(sc: dict) -> dict:
    m = sc.get("metadata") or {}
    return {"title": m.get("title") or sc.get("filename") or "", "artists": m.get("artists") or [],
            "album": m.get("album") or "", "duration": sc.get("duration"), "at": sc["trashed"]["at"],
            "youtube_id": sc.get("youtube_id") or "", "size": _file_size(sc.get("track_id") or "")}


def _file_size(tid: str) -> int:
    """Bytes of a track's file in the Trash (the Trash's Size card); 0 when it has none."""
    for path in glob.glob(os.path.join(glob.escape(_dir()), f"{glob.escape(tid)}.*")) if tid else []:
        if os.path.basename(path) != "index.json":
            try:
                return os.path.getsize(path)
            except OSError:
                return 0
    return 0


def is_trashed(sc: Optional[dict]) -> bool:
    return bool((sc or {}).get("trashed"))


def _places_out(track_id: str) -> tuple:
    """Take the track out of every playlist and share link; returns where it was."""
    from .store import _save_playlist, read_playlist_sidecar
    from . import shares
    pls = []
    for pl in db.list_playlists():
        doc = read_playlist_sidecar(pl["id"]) or {}
        ids = list(doc.get("track_ids") or [])
        if track_id in ids:
            pls.append([pl["id"], ids.index(track_id)])
            ids = [t for t in ids if t != track_id]
            _save_playlist(pl["id"], name=doc.get("name", pl["name"]), kind=doc.get("kind", pl["kind"]),
                           filters=doc.get("filters"), sort=doc.get("sort"), track_ids=ids,
                           has_cover=doc.get("has_cover", False), position=doc.get("position"))
    return pls, shares.take_out_track(track_id)


def _places_back(track_id: str, pls: list, links: list) -> None:
    from .store import _save_playlist, read_playlist_sidecar
    from . import shares
    for pid, at in pls or []:
        doc = read_playlist_sidecar(pid)
        if not doc:
            continue  # the playlist was deleted meanwhile
        ids = [t for t in doc.get("track_ids") or [] if t != track_id]
        ids.insert(min(int(at), len(ids)), track_id)
        _save_playlist(pid, name=doc.get("name", ""), kind=doc.get("kind", "manual"), filters=doc.get("filters"),
                       sort=doc.get("sort"), track_ids=ids, has_cover=doc.get("has_cover", False),
                       position=doc.get("position"))
    shares.put_back_track(track_id, links or [])


def trash(audio_id: int) -> dict:
    """Move a library track to the Trash."""
    from .store import read_sidecar, write_sidecar
    with _lock:
        detail = db.get_audio_detail(audio_id)
        if not detail:
            raise TrashError("Track not found")
        tid = detail.get("track_id") or detail["youtube_id"]
        sc = read_sidecar(tid) or {}
        rel = sc.get("rel_path") or detail.get("rel_path")
        if rel and not os.path.exists(os.path.join(DOWNLOAD_DIR, rel)):
            if folder.away():
                raise folder.FolderAway()
            return _remove_missing(audio_id, tid, sc)
        os.makedirs(_dir(), exist_ok=True)
        trash_rel = None
        if rel:
            trash_rel = os.path.join(".ametone", "trash", f"{tid}{os.path.splitext(rel)[1]}")
            os.replace(os.path.join(DOWNLOAD_DIR, rel), os.path.join(DOWNLOAD_DIR, trash_rel))
        pls, links = _places_out(tid)
        sc.setdefault("track_id", tid)
        sc["trashed"] = {"at": int(time.time()), "rel_path": rel, "playlists": pls, "shares": links}
        if trash_rel:
            sc["rel_path"] = trash_rel  # the start-up clean-up keeps a sidecar whose file exists
        write_sidecar(tid, sc)
        db.delete_audio(audio_id)
        idx = _read_index()
        idx[tid] = _entry(sc)
        writeback.write_json(_index_path(), idx)
        # `playlists`: the ones it was taken out of, so a page can lower their counts in place.
        return {"track_id": tid, **idx[tid], "playlists": [pid for pid, _ in pls]}


def _remove_missing(audio_id: int, tid: str, sc: dict) -> dict:
    """Remove a track whose file is not there (LIB-62): there is nothing to keep in the Trash, so its record goes for
    good, with its place in playlists and links, and its archived original when no other track uses it."""
    from . import library_files
    from .store import sidecar_path_for
    pls, _ = _places_out(tid)
    db.delete_audio(audio_id)
    writeback.remove(sidecar_path_for(tid))
    library_files.forget(tid)
    _drop_original(sc.get("youtube_id") or "", _read_index())
    return {"track_id": tid, "gone": True, "playlists": [pid for pid, _ in pls]}


def _drop_original(vid: str, idx: dict) -> None:
    """Delete an archived original no track uses, in the library or in the Trash."""
    if not vid or db.count_tracks_for_video(vid) or any(v.get("youtube_id") == vid for v in idx.values()):
        return
    from .render import find_original
    orig = find_original(ORIGINALS_DIR, vid)
    if orig and os.path.exists(orig):
        try:
            os.remove(orig)
        except OSError as e:
            log.warning("Trash: could not delete the original %s: %s", orig, e)


def items() -> list:
    """What is in the Trash, newest first, with the days left."""
    now = time.time()
    idx = _read_index()
    # Entries written before the Size card have no size: measured once and kept (2026-12-10).
    missing = [k for k, v in idx.items() if "size" not in v]
    if missing:
        with _lock:
            idx = _read_index()
            for k in missing:
                if k in idx:
                    idx[k]["size"] = _file_size(k)
            writeback.write_json(_index_path(), idx)
    out = [{"track_id": k, **v, "days_left": max(0, DAYS - int((now - v["at"]) // 86400))} for k, v in idx.items()]
    return sorted(out, key=lambda x: -x["at"])


def restore(track_id: str) -> dict:
    """Put a track back where it was: its file, Browse, its playlists and links at the same places."""
    from .store import get_unique_path, read_sidecar, write_sidecar
    with _lock:
        sc = read_sidecar(track_id)
        if not is_trashed(sc):
            raise TrashError("That track is not in the Trash.")
        t = sc.pop("trashed")
        rel = t.get("rel_path") or sc.get("rel_path")
        here = os.path.join(DOWNLOAD_DIR, sc.get("rel_path") or "")
        if rel and os.path.isfile(here) and os.path.normpath(here) != os.path.normpath(os.path.join(DOWNLOAD_DIR, rel)):
            dest = get_unique_path(os.path.dirname(os.path.join(DOWNLOAD_DIR, rel)), os.path.basename(rel))
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            os.replace(here, dest)
            sc["rel_path"] = os.path.relpath(dest, DOWNLOAD_DIR)
            sc["filename"] = os.path.basename(dest)
        write_sidecar(track_id, sc)
        db.upsert_from_sidecar(sc, f"{track_id}.json")
        _places_back(track_id, t.get("playlists"), t.get("shares"))
        idx = _read_index()
        idx.pop(track_id, None)
        writeback.write_json(_index_path(), idx)
    if sc.get("file_pending"):  # a tag edit made just before it was deleted: the file follows now
        from .store import sync_pending_file
        sync_pending_file(track_id)
    # `playlists`: the ones it went back into, so a page can raise their counts in place.
    return {"track_id": track_id, "restored": True, "playlists": [pid for pid, _ in t.get("playlists") or []]}


def _forget(track_id: str, idx: dict) -> None:
    """Delete one trashed track for good (with _lock held)."""
    from .store import read_sidecar, sidecar_path_for
    sc = read_sidecar(track_id) or {}
    if not is_trashed(sc):
        idx.pop(track_id, None)
        return
    p = os.path.join(DOWNLOAD_DIR, sc.get("rel_path") or "")
    if sc.get("rel_path", "").startswith(os.path.join(".ametone", "trash")) and os.path.isfile(p):
        os.remove(p)
    writeback.remove(sidecar_path_for(track_id))
    vid = sc.get("youtube_id") or ""
    idx.pop(track_id, None)
    _drop_original(vid, idx)


def delete_forever(track_id: str) -> None:
    with _lock:
        idx = _read_index()
        if track_id not in idx:
            raise TrashError("That track is not in the Trash.")
        _forget(track_id, idx)
        writeback.write_json(_index_path(), idx)


def empty() -> int:
    with _lock:
        idx = _read_index()
        n = len(idx)
        for tid in list(idx):
            _forget(tid, idx)
        writeback.write_json(_index_path(), idx)
        return n


def purge_old() -> int:
    """Tracks in the Trash for DAYS or more go for good (at start and once a day)."""
    cutoff = time.time() - DAYS * 86400
    with _lock:
        idx = _read_index()
        old = [k for k, v in idx.items() if v.get("at", 0) <= cutoff]
        for tid in old:
            _forget(tid, idx)
        if old:
            writeback.write_json(_index_path(), idx)
            log.info("Trash: %d track(s) older than %d days deleted for good.", len(old), DAYS)
        return len(old)


def start() -> None:
    def loop():
        while True:
            try:
                purge_old()
            except Exception as e:
                log.warning("Trash clean-up failed: %s", e)
            time.sleep(86400)
    threading.Thread(target=loop, daemon=True, name="trash").start()
