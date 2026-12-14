"""Music files moved, renamed, changed or deleted outside Ametone (spec LIB-59 to LIB-62, owner 2026-12-13).

A file that is not where it was takes nothing from its track: the record, its place in playlists, plays and the archived
original stay, with no time limit, and the track is shown as missing until the file is back or someone removes it. A
file that turns up under another name or in another folder is linked to its track: by the hidden id Ametone writes into
every file it saves (file_tags.py), or, for a file from before that, by its size and date.

Details another program changed in a file win over the record's, only the ones that changed: compared with `wrote` in
the sidecar, the file's details as Ametone left them, so an edit of ours that still waits (writeback.py) is not undone.

Nothing scans: the system's change notices (folder_watch.py), one look at names, sizes and dates at the start, a look at
a file that is played, and Look for New Files. Only a changed file is opened, and only its tags. Sizes and dates are in
`.ametone/files.json`, which may be lost: it is then made again from the files as they are.
"""
import datetime
import os
import threading
from typing import Callable, Iterable, Optional

from . import file_tags, folder, writeback
from .config import BROWSER_DOWNLOAD_MODE, DOWNLOAD_DIR, db, log

_look = threading.RLock()  # one look at a time
_map_lock = threading.Lock()
_map: Optional[dict] = None
_tell: list = []  # called with {"lost": n, "changed": bool} after a look that changed something


def on_news(fn: Callable[[dict], None]) -> None:
    _tell.append(fn)


def _path() -> str:
    return os.path.join(DOWNLOAD_DIR, ".ametone", "files.json")


def _known() -> dict:
    """{"files": {track id: [size, date]}, "others": {path: [size, date, id]}}: the files as last seen, and those that
    are no track's, so they are opened once only."""
    global _map
    with _map_lock:
        if _map is None:
            d = writeback.read_json(_path()) or {}
            _map = {k: d.get(k) if isinstance(d.get(k), dict) else {} for k in ("files", "others")}
        return _map


def _save() -> None:
    with _map_lock:
        writeback.write_json(_path(), _map, compact=True)


def _abs(rel: str) -> str:
    return os.path.join(DOWNLOAD_DIR, rel)


def _sig(path: str) -> Optional[list]:
    try:
        st = os.stat(path)
        return [st.st_size, st.st_mtime_ns]
    except OSError:
        return None


def note(sidecar: dict, own: bool = True) -> None:
    """Ametone just wrote this track's file (`own`: its id goes in), or took a file in as it is: keep what it holds and
    its size and date, so that nobody takes it for a change made outside. The caller writes the sidecar."""
    tid, rel = sidecar.get("track_id") or sidecar.get("youtube_id"), sidecar.get("rel_path")
    if not tid or not rel or BROWSER_DOWNLOAD_MODE or not os.path.exists(_abs(rel)):
        return
    if own and folder.library_id():
        file_tags.write_id(_abs(rel), f"{folder.library_id()}/{tid}")
    try:
        sidecar["wrote"] = _kept(file_tags.details(_abs(rel)))
    except Exception:
        sidecar.pop("wrote", None)  # no tags to compare: then only its size and date are known
    _known()["files"][tid] = _sig(_abs(rel))
    _save()
    db.set_missing([tid], False)


def _kept(details: dict) -> dict:
    return {k: v for k, v in details.items() if k != "id" and v}


def there(sidecar: dict) -> bool:
    rel = sidecar.get("rel_path")
    return bool(rel) and os.path.exists(_abs(rel))


def _audio(name: str) -> bool:
    from .jobs import ALLOWED_UPLOAD_EXTS
    return not name.startswith(".") and os.path.splitext(name)[1].lower().lstrip(".") in ALLOWED_UPLOAD_EXTS


def _walk(top: str) -> Iterable[str]:
    for root, dirs, files in os.walk(top):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for f in files:
            if _audio(f):
                yield os.path.join(root, f)


def look(paths: Optional[Iterable[str]] = None, search: bool = True) -> dict:
    """Bring the records in line with the files. `paths`: the files and folders that changed (else every track's file);
    `search`: also look through the folder for files that moved (only names, when something is missing).
    Returns {"lost", "found", "changed"}: lists of track ids."""
    out = {"lost": [], "found": [], "changed": []}
    if BROWSER_DOWNLOAD_MODE or folder.away():
        return out
    with _look:
        rows = db.track_files()
        known = _known()
        before = repr(known)
        some = None if paths is None else {os.path.normpath(p) for p in paths}
        gone, back = [], []
        for r in rows:
            p = os.path.normpath(_abs(r["rel_path"]))
            if some is not None and p not in some and not any(p.startswith(s + os.sep) for s in some):
                continue
            sig = _sig(p)
            was = known["files"].get(r["track_id"])
            if sig is None:
                gone.append(r)
            elif was is None and not r["missing"]:
                known["files"][r["track_id"]] = sig  # first seen: as it is now
            elif was != sig and _another(r["track_id"], p):
                gone.append(r)  # its place was taken by another file: its own is elsewhere, or gone
            elif r["missing"]:
                back.append(r)
            elif was != sig and _take(r["track_id"]):
                out["changed"].append(r["track_id"])
        for r in back:
            _take(r["track_id"])
            out["found"].append(r["track_id"])
        missing = {r["track_id"]: r for r in rows if r["missing"]} | {r["track_id"]: r for r in gone}
        for r in back:
            missing.pop(r["track_id"], None)
        if gone and folder.away():  # they are gone because all of it is
            return {"lost": [], "found": [], "changed": []}
        if missing:
            where = _walk(DOWNLOAD_DIR) if some is None and search else (
                f for p in some or () for f in (_walk(p) if os.path.isdir(p) else [p] if _audio(os.path.basename(p)) and os.path.isfile(p) else []))
            for tid in _link(where, missing, rows, known):
                missing.pop(tid, None)
                out["found"].append(tid)
        out["lost"] = [r["track_id"] for r in gone if r["track_id"] in missing and not r["missing"]]
        db.set_missing(out["found"], False)
        db.set_missing(out["lost"], True)
        ids = {r["track_id"] for r in rows}
        for tid in [t for t in known["files"] if t not in ids]:
            del known["files"][tid]
        if repr(known) != before:
            _save()
    if any(out.values()):
        log.info("Music files changed outside Ametone: %d not found, %d found again, %d with other details.", *(len(out[k]) for k in ("lost", "found", "changed")))
        from . import compact
        compact.kick()
        for fn in _tell:
            fn({"lost": len(out["lost"])})
    return out


def _link(files: Iterable[str], missing: dict, rows: list, known: dict) -> list:
    """Give files that are no track's to the missing tracks they belong to. Returns the tracks found."""
    taken = {os.path.normpath(r["rel_path"]) for r in rows if r["track_id"] not in missing}
    mine = folder.library_id() + "/"
    found, others = [], known["others"]
    for path in files:
        rel = os.path.normpath(os.path.relpath(path, DOWNLOAD_DIR))
        if rel in taken or rel.startswith("."):
            continue
        sig = _sig(path)
        if sig is None:
            continue
        seen = others.get(rel)
        if not seen or seen[:2] != sig:
            try:
                given = _details(path)["id"]
            except Exception:
                given = ""
            seen = others[rel] = [*sig, given]
        named = seen[2][len(mine):] if len(mine) > 1 and seen[2].startswith(mine) else ""
        # By size and date first when they say which one it is: a copy made earlier still has its source's id in it.
        ext = os.path.splitext(rel)[1].lower()
        alike = [t for t, r in missing.items() if os.path.splitext(r["rel_path"])[1].lower() == ext and _like(known["files"].get(t), sig)]
        tid = named if named in alike else alike[0] if len(alike) == 1 else named if named in missing else None
        if not tid or tid in found:
            continue
        if _take(tid, rel) is not None:
            others.pop(rel, None)
            found.append(tid)
    for rel in [r for r in others if not os.path.exists(_abs(r))]:
        del others[rel]
    return found


_last: tuple = (None, None, None)


def _details(path: str) -> dict:
    """file_tags.details, read once for one version of a file."""
    global _last
    sig = _sig(path)
    if _last[:2] != (path, sig):
        _last = (path, sig, file_tags.details(path))
    return _last[2]


def _another(tid: str, path: str) -> bool:
    """Is the file in this track's place another recording, and not its own one changed? Its own has the track's id, or
    at least its title or its length."""
    from .store import read_sidecar
    try:
        now = _details(path)
    except Exception:
        return False
    sc = read_sidecar(tid) or {}
    if len(folder.library_id()) and now["id"] == f"{folder.library_id()}/{tid}":
        return False
    title = ((sc.get("wrote") or {}).get("title") or [(sc.get("metadata") or {}).get("title") or ""])[0]
    same_title = bool(title) and (now["title"] or [""])[0].strip().casefold() == title.strip().casefold()
    return not same_title and abs((now["length"] or 0) - (sc.get("duration") or 0)) > 1.5


def _like(was: Optional[list], now: list) -> bool:
    """The same size and date (some drives keep whole or even seconds only)."""
    return bool(was) and was[0] == now[0] and abs(was[1] - now[1]) < 2_000_000_000


def _take(tid: str, rel: Optional[str] = None) -> Optional[bool]:
    """One track's record follows its file: its new place (`rel`) and the details another program changed. True when the
    record changed, None when there is none."""
    from . import merge
    from .store import SIDECAR_LOCK, read_sidecar, write_sidecar
    with SIDECAR_LOCK:
        sc = read_sidecar(tid)
        if not sc or sc.get("trashed"):
            return None
        moved = bool(rel) and os.path.normpath(sc.get("rel_path") or "") != rel
        if moved:
            sc["rel_path"], sc["filename"] = rel, os.path.basename(rel)
        path = _abs(sc["rel_path"])
        sig = _sig(path)
        try:
            now = _details(path)
        except Exception as e:
            # Not readable as audio (still being copied, say): looked at again when it changes next.
            log.info("%s cannot be read yet: %s", os.path.basename(path), e)
            now = None
        edited = False
        if now:
            was = sc.get("wrote") or file_tags.as_written(sc)
            meta = sc.get("metadata") or {}
            new = file_tags.changes(now, was, meta) if was else {}
            stamp = datetime.datetime.now().isoformat()
            if new:
                after = {**meta, **new}
                notes = {"lost": {}}
                if sc.get("file_pending"):  # an edit of ours not in the file yet: the file's value wins, ours is kept aside
                    notes["lost"] = {k: {"value": meta.get(k), "by": (sc.get("edited") or {}).get(k, {}).get("by") or "", "at": (sc.get("edited") or {}).get(k, {}).get("at")}
                                     for k in new if k in (sc.get("edited") or {})}
                merge.stamp(sc, meta, after, "file", notes)
                sc["metadata"] = after
            length, before = now["length"], sc.get("duration") or 0
            audio = bool(length) and abs(length - before) > 1.5  # another recording, or cut: its copies are made again
            picture = bool(was) and not was.get("guessed") and now["cover"] != (was.get("cover") or "")
            edited = bool(new) or audio or picture
            if edited:
                if audio:
                    sc["duration"] = length
                    sc.pop("audio_at", None)
                else:
                    sc.setdefault("audio_at", sc.get("updated_at"))
                sc["updated_at"] = stamp
            sc["wrote"] = _kept(now)
        if now or moved:
            write_sidecar(tid, sc)
            db.upsert_from_sidecar(sc, f"{tid}.json")
        if sig:
            _known()["files"][tid] = sig
    if sc.get("file_pending"):
        writeback.defer_job(tid)  # its own edit could not be written while the file was gone
    return edited or moved


def reserved(path: str) -> bool:
    """This place belongs to a track whose file is not there now: nothing else may be put in it, or it would be taken
    for that track's file."""
    if BROWSER_DOWNLOAD_MODE or not DOWNLOAD_DIR:
        return False
    rel = os.path.normpath(os.path.relpath(path, DOWNLOAD_DIR))
    return any(r["missing"] and os.path.normpath(r["rel_path"]) == rel for r in db.track_files())


def link(path: str) -> Optional[str]:
    """A file that was just put into the library: the missing track it belongs to, or None."""
    rows = db.track_files()
    missing = {r["track_id"]: r for r in rows if r["missing"]}
    if not missing:
        return None
    with _look:
        found = _link([path], missing, rows, _known())
        db.set_missing(found, False)
        _save()
    return found[0] if found else None


def forget(track_id: str) -> None:
    _known()["files"].pop(track_id, None)
    _save()


_soon: Optional[threading.Timer] = None
_waiting: set = set()
_first = 0.0
QUIET_S, LONGEST_S = 2.5, 20.0


def soon(paths: Iterable[str]) -> None:
    """Something happened to these files: look once it has been quiet for a moment, so that a move (gone here, there
    again a moment later) or a folder being copied is one look."""
    import time
    global _soon, _first
    with _map_lock:
        if not _waiting:
            _first = time.monotonic()
        _waiting.update(paths)
        if _soon:
            _soon.cancel()
        wait = max(0.1, min(QUIET_S, _first + LONGEST_S - time.monotonic()))
        _soon = threading.Timer(wait, _now)
        _soon.daemon = True
        _soon.start()


def _now() -> None:
    with _map_lock:
        paths = set(_waiting)
        _waiting.clear()
    try:
        look(paths)
    except folder.FolderAway:
        pass
    except Exception as e:
        log.warning("Looking at changed music files failed: %s", e, exc_info=True)


def played(detail: dict) -> None:
    """A track is being played: is its file still the one we know? (A music folder on a share changed from another
    computer gives no notice.)"""
    rel, tid = detail.get("rel_path"), detail.get("track_id")
    if rel and tid and _known()["files"].get(tid) != _sig(_abs(rel)):
        soon([_abs(rel)])
