"""Changes a device kept while this server was away, or that it sends as they are made: POST /changes (SRV-40)."""
import re
import threading
from datetime import UTC, datetime, timedelta

import anyio
import httpx
from fastapi import APIRouter, Body, HTTPException, Request

from .. import accounts, auth, merge, taken
from ..config import db, log
from ..store import _require_library
from .library import library_favorite, library_patch, library_played
from .playlists import playlist_add_track, playlist_remove_track, playlist_update

router = APIRouter()
MAX = 100
# Kind "request": any other change of one's own, sent as the device made it and made through this server's own route.
_REQUESTS = [(m, re.compile(p)) for m, p in (
    ("PUT", r"/pins"), ("PUT", r"/fx-presets"),
    ("POST", r"/playlists(/reorder)?"), ("PATCH", r"/playlists/[^/]+"), ("DELETE", r"/playlists/[^/]+"),
    ("PATCH", r"/shares/[^/]+"),
    ("DELETE", r"/library/\{id\}"), ("POST", r"/library/trash/[^/]+/restore"), ("POST", r"/library/(set-aside|resolve)"),
)]
_PICTURES = ("cover_base64", "thumbnail_base64")
_lock = threading.Lock()  # one package at a time: the same one sent twice at once must not count twice


def _request(c: dict, request: Request):
    """A change as the device made it (method, path, body), through this server's own route with the same sign-in, so
    every role check applies. `track` stands for `{id}` in the path, `tracks` for the body's `ids` (numbers change)."""
    method, path, body = str(c.get("method") or "").upper(), str(c.get("path") or ""), c.get("body")
    if not any(method == m and rx.fullmatch(path) for m, rx in _REQUESTS) or (isinstance(body, dict) and any(body.get(k) for k in _PICTURES)):
        raise HTTPException(status_code=422, detail="This change needs the server.")
    if "{id}" in path:
        audio_id = db.id_for(0, str(c.get("track") or ""))
        if not audio_id:
            raise HTTPException(status_code=404, detail="Track not found")
        path = path.replace("{id}", str(audio_id))
    if isinstance(c.get("tracks"), list) and isinstance(body, dict):
        body = {**body, "ids": [i for t in c["tracks"] if (i := db.id_for(0, str(t)))]}
    return anyio.from_thread.run(_call, request, method, path, body)


async def _call(request: Request, method: str, path: str, body):
    from ..app import app
    skip = ("content-length", "content-type", "transfer-encoding", "accept-encoding")
    headers = {k: v for k, v in request.headers.items() if k.lower() not in skip}
    peer = (request.client.host, request.client.port) if request.client else ("127.0.0.1", 0)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app, client=peer), base_url=f"{request.url.scheme}://{request.url.netloc}") as h:
        r = await h.request(method, path, json=body, headers=headers) if body is not None else await h.request(method, path, headers=headers)
    try:
        answer = r.json()
    except ValueError:
        answer = None
    if r.status_code >= 400:
        raise HTTPException(status_code=r.status_code, detail=(answer or {}).get("detail") if isinstance(answer, dict) else r.text[:200])
    return answer


def _apply(c: dict, offset: timedelta, editor: bool, request: Request):
    """Make one change; its answer is the one the change's own route gives."""
    kind = c.get("kind")
    if kind == "request":
        return _request(c, request)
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
        return playlist_add_track(pid, {"track_id": str(c.get("track") or ""), "at": at})
    if kind == "playlist-remove":
        return playlist_remove_track(pid, str(c.get("track") or ""))
    if kind == "playlist-order" and isinstance(c.get("tracks"), list):
        return playlist_update(pid, {"track_ids": [str(t) for t in c["tracks"]]})
    raise HTTPException(status_code=422, detail="This server does not know this change.")


@router.post("/changes")
def take_changes(request: Request, payload: dict = Body(...)):
    """Changes made while away, up to 100 in order: each with its `id`, `at` and `kind`, answered on its own (`results`),
    so a refused one holds nothing up; a known id answers 200 and is not made again. `now` corrects a wrong clock."""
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
                answer = _apply(c, offset, editor, request)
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
