"""Playlists."""
import base64
import re
import os
import uuid
from fastapi import APIRouter, Body, HTTPException, Query, Response
from typing import Optional
from fastapi.responses import FileResponse
from .. import accounts, covers, share_source
from ..render import normalize_cover
from .. import writeback
from ..config import db, log
from ..store import _require_library, _save_playlist, not_set_aside, playlist_cover_path, playlist_sidecar_path

router = APIRouter()


def _mine(pid: str) -> Optional[dict]:
    """A playlist of this request's account (accounts.py); another account's is as good as missing."""
    pl = db.get_playlist(pid)
    return pl if pl and accounts.owns(pl.get("owner")) else None


@router.post("/playlists/reorder")
def playlists_reorder(payload: dict = Body(...)):
    _require_library()
    ids = payload.get("ids") or []
    for i, pid in enumerate(ids):
        pl = _mine(pid)
        if not pl:
            continue
        _save_playlist(pid, name=pl["name"], kind=pl["kind"], filters=pl["filters"],
                       sort=pl["sort"], track_ids=pl["track_ids"], has_cover=pl["has_cover"],
                       position=i)
    return {"ok": True}


@router.get("/playlists")
def playlists_list(holding: Optional[str] = Query(None, description="A track id: `holding` lists this account's playlists that hold it")):
    _require_library()
    items = [p for p in db.list_playlists() if accounts.owns(p.get("owner"))]
    if holding is None:
        return {"items": items}
    mine = {p["id"] for p in items}
    return {"items": items, "holding": [pid for pid in db.playlists_holding(holding) if pid in mine]}


@router.get("/playlists/{pid}")
def playlist_detail(pid: str):
    _require_library()
    pl = _mine(pid)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return pl


@router.post("/playlists")
def playlist_create(payload: dict = Body(...)):
    _require_library()
    # `id`: one a device chose for a playlist made while the server was away (sent again, it is the same playlist).
    pid = str(payload.get("id") or "")
    if not re.fullmatch(r"[0-9a-f]{12}", pid):
        pid = uuid.uuid4().hex[:12]
    elif db.get_playlist(pid):
        if _mine(pid):
            return _mine(pid)
        pid = uuid.uuid4().hex[:12]
    name = (payload.get("name") or "Untitled").strip() or "Untitled"
    kind = "dynamic" if payload.get("kind") == "dynamic" else "manual"
    filters = payload.get("filters") or []
    sort = payload.get("sort") or {}
    has_cover = False
    if payload.get("cover_base64"):
        try:
            data, _ = normalize_cover(base64.b64decode(payload["cover_base64"]), max_side=600)
            if data:
                writeback.write_bytes(playlist_cover_path(pid), data)  # batched (spec SRV-06)
                has_cover = True
        except Exception as e:
            log.warning("playlist cover save failed: %s", e)
    return _save_playlist(pid, name=name, kind=kind, filters=filters, sort=sort,
                          track_ids=[], has_cover=has_cover)


@router.patch("/playlists/{pid}")
def playlist_update(pid: str, payload: dict = Body(...)):
    _require_library()
    pl = _mine(pid)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    name = (payload.get("name") if payload.get("name") is not None else pl["name"]).strip() or pl["name"]
    kind = payload.get("kind") or pl["kind"]
    filters = payload.get("filters") if payload.get("filters") is not None else pl["filters"]
    sort = payload.get("sort") if payload.get("sort") is not None else pl["sort"]
    has_cover = pl["has_cover"]
    if "cover_base64" in payload and payload["cover_base64"] is None:
        # Explicit null removes the cover (the playlist dialog's x on the cover tile).
        writeback.remove(playlist_cover_path(pid))
        has_cover = False
    elif payload.get("cover_base64"):
        try:
            data, _ = normalize_cover(base64.b64decode(payload["cover_base64"]), max_side=600)
            if data:
                writeback.write_bytes(playlist_cover_path(pid), data)  # batched (spec SRV-06)
                has_cover = True
        except Exception as e:
            log.warning("playlist cover save failed: %s", e)
    track_ids = pl["track_ids"]
    incoming = payload.get("track_ids")
    if isinstance(incoming, list):
        # Reorder: keep only ids already in the playlist, in the requested order
        # (anything omitted stays, appended in its old order). Never adds tracks.
        known = set(track_ids)
        wanted = [t for t in dict.fromkeys(incoming) if t in known]
        track_ids = wanted + [t for t in track_ids if t not in set(wanted)]
    return _save_playlist(pid, name=name, kind=kind, filters=filters, sort=sort,
                          track_ids=track_ids, has_cover=has_cover)


@router.delete("/playlists/{pid}")
def playlist_delete(pid: str):
    _require_library()
    if not _mine(pid):
        raise HTTPException(status_code=404, detail="Playlist not found")
    share_source.playlist_leaving(pid)  # links that keep up with it stay as plain copies
    if not db.delete_playlist(pid):
        raise HTTPException(status_code=404, detail="Playlist not found")
    writeback.remove(playlist_sidecar_path(pid))
    for p in (playlist_cover_path(pid),):
        try:
            writeback.remove(p)
        except Exception as e:
            log.warning("Failed to delete %s: %s", p, e)
    return {"deleted": True}


@router.post("/playlists/{pid}/tracks")
def playlist_add_track(pid: str, payload: dict = Body(...)):
    _require_library()
    pl = _mine(pid)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    tid = payload.get("track_id") or payload.get("youtube_id")
    if not tid:
        raise HTTPException(status_code=422, detail="track_id required")
    ids = pl["track_ids"]
    if tid not in ids:
        not_set_aside(str(tid), payload.get("at"))
        ids.append(tid)
    return _save_playlist(pid, name=pl["name"], kind=pl["kind"], filters=pl["filters"],
                          sort=pl["sort"], track_ids=ids, has_cover=pl["has_cover"])


@router.delete("/playlists/{pid}/tracks/{track_id}")
def playlist_remove_track(pid: str, track_id: str):
    _require_library()
    pl = _mine(pid)
    if not pl:
        raise HTTPException(status_code=404, detail="Playlist not found")
    ids = [x for x in pl["track_ids"] if x != track_id]
    return _save_playlist(pid, name=pl["name"], kind=pl["kind"], filters=pl["filters"],
                          sort=pl["sort"], track_ids=ids, has_cover=pl["has_cover"])


@router.get("/playlists/{pid}/cover")
def playlist_cover(pid: str, s: Optional[int] = Query(None)):
    _require_library()
    if not _mine(pid):  # another account's playlist is as good as missing
        raise HTTPException(status_code=404, detail="No cover")
    lib_path = playlist_cover_path(pid)
    if not writeback.exists(lib_path):
        raise HTTPException(status_code=404, detail="No cover")
    path = writeback.path(lib_path)  # a picture waiting to be written is read from the cache
    size = covers.snap(s)
    if size:
        data = covers.sized("pl-" + pid, str(writeback.mtime(lib_path)), size, lambda: open(path, "rb").read())
        if data:
            return Response(content=data, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=604800"})
    return FileResponse(path, media_type="image/jpeg",
                        headers={"Cache-Control": "private, max-age=604800"})
