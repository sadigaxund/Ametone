"""Changes a device kept while this server was away, or that it sends as they are made: POST /changes (SRV-40)."""
import threading
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Body, HTTPException, Request

from .. import accounts, auth, merge, taken
from ..config import db, log
from ..store import _require_library
from .library import library_favorite, library_patch, library_played
from .playlists import playlist_add_track, playlist_remove_track, playlist_update

router = APIRouter()
MAX = 100
_lock = threading.Lock()  # one package at a time: the same one sent twice at once must not count twice


def _apply(c: dict, offset: timedelta, editor: bool):
    """Make one change; its answer is the one the change's own route gives."""
    kind = c.get("kind")
    when = merge.utc(c.get("at"), offset)
    at = when.isoformat() if when else None
    if kind in ("favorite", "played", "edit"):
        tid = str(c.get("track") or "")
        audio_id = db.id_for(0, tid) if tid else 0
        if not audio_id:
            raise HTTPException(status_code=404, detail="Track not found")
        if kind == "favorite":
            return library_favorite(audio_id, {"favorite": bool(c.get("favorite")), "at": at})
        if kind == "played":
            return library_played(audio_id, {"at": at})
        if not editor:
            raise HTTPException(status_code=403, detail="Only an editor or admin can change tracks.")
        values, base, times = c.get("set"), c.get("base"), c.get("times")
        if not isinstance(values, dict) or not values:
            raise HTTPException(status_code=422, detail="This change says nothing to change.")
        body = {k: v for k, v in values.items() if k not in ("base", "at", "times")}
        if at:
            body["at"] = at
        if isinstance(base, dict):
            body["base"] = base
        if isinstance(times, dict):
            body["times"] = {k: t.isoformat() for k, v in times.items() if (t := merge.utc(v, offset))}
        return library_patch(audio_id, body)
    pid = str(c.get("playlist") or "")
    if kind == "playlist-add":
        return playlist_add_track(pid, {"track_id": str(c.get("track") or "")})
    if kind == "playlist-remove":
        return playlist_remove_track(pid, str(c.get("track") or ""))
    if kind == "playlist-order" and isinstance(c.get("tracks"), list):
        return playlist_update(pid, {"track_ids": [str(t) for t in c["tracks"]]})
    raise HTTPException(status_code=422, detail="This server does not know this change.")


@router.post("/changes")
def take_changes(request: Request, payload: dict = Body(...)):
    """
    `changes`: up to 100, made in this order, each with an `id` of its own, when it was made (`at`) and its `kind`:
    favorite {track, favorite}, played {track}, edit {track, set, base, times?}, playlist-add and playlist-remove
    {playlist, track}, playlist-order {playlist, tracks}. `now` is the device's clock, so a wrong one is corrected.
    Each is answered on its own (`results`: id, status as of its own route, its answer with `reply`), so a refused one
    holds nothing up. An id already taken is answered 200 and not made again.
    """
    _require_library()
    changes = payload.get("changes")
    if not isinstance(changes, list) or len(changes) > MAX or not all(isinstance(c, dict) and c.get("id") for c in changes):
        raise HTTPException(status_code=422, detail=f"Send a list of up to {MAX} changes, each with an id.")
    offset = timedelta(0)
    if payload.get("now"):
        try:
            clock = datetime.fromisoformat(str(payload["now"]).replace("Z", "+00:00"))
            offset = datetime.now(UTC) - (clock if clock.tzinfo else clock.replace(tzinfo=UTC))
        except ValueError:
            pass
    user = getattr(request.state, "user", None)
    editor = not auth.enabled() or auth.at_least(user, "editor")
    who, results, done = accounts.me(), [], []
    with _lock:
        known = taken.known(who)
        for c in changes:
            cid = str(c["id"])[:80]
            if cid in known:
                results.append({"id": cid, "status": 200, "repeated": True})
                continue
            try:
                answer = _apply(c, offset, editor)
                results.append({"id": cid, "status": 200, **({"answer": answer} if payload.get("reply") else {})})
            except HTTPException as e:
                results.append({"id": cid, "status": e.status_code, "detail": e.detail})
                if e.status_code >= 500:
                    continue  # it may work the next time
            except Exception as e:
                log.warning("a waiting change (%s) failed: %s", c.get("kind"), e, exc_info=True)
                results.append({"id": cid, "status": 500, "detail": "The server could not make this change."})
                continue
            known.add(cid)
            done.append(cid)
        taken.add(who, done)
    return {"results": results}
