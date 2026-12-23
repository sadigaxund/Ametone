"""Shared playback across devices (playback.py): events stream and the handover."""
from fastapi import APIRouter, Body, Query, Request
from fastapi.responses import JSONResponse, StreamingResponse
from .. import accounts, playback, playback_control
from ..store import _require_library

router = APIRouter()


def _room() -> playback.Room:
    """This account's shared playback (one per account: nobody sees or takes over another's music)."""
    return playback.room(accounts.me())


def _refused(r: playback.Room) -> JSONResponse:
    """409 with the current shared playback, so the device catches up and the user can press again."""
    return JSONResponse(playback.snapshot(r), status_code=409)


@router.get("/playback/events")
async def playback_events(request: Request, device: str = Query(...), name: str = Query(""), kind: str = Query(""),
                          alone: bool = Query(False), takes: bool = Query(False), controls: bool = Query(False)):
    """Shared playback: the state on connect, then every change (server-sent events), with a ping every 15 s.
    `alone`: a device with its own player, which hears only the library's news;
    `takes`: and the music others send it, `controls`: and their presses."""
    _require_library()
    stream = playback.events_alone(_room(), device, request.is_disconnected, name, kind, takes, controls) if alone else playback.events(_room(), device, name, kind, request.is_disconnected)
    return StreamingResponse(stream, media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.get("/playback/list")
async def playback_list():
    """The shared play list (track_ids), fetched when `list_version` changes."""
    _require_library()
    return playback.get_list(_room())


@router.post("/playback/report")
async def playback_report(payload: dict = Body(...)):
    """The active device reports what it plays (position, playing, track, order...; `list` only when it changed)."""
    _require_library()
    r = _room()
    try:
        return playback.report(r, str(payload.get("device") or ""), payload)
    except playback.Refused:
        return _refused(r)


@router.post("/playback/take")
async def playback_take(payload: dict = Body(...)):
    """A device starts taking over (a player control was used on it); refused when its view is stale."""
    _require_library()
    r = _room()
    try:
        return playback.take(r, str(payload.get("device") or ""), int(payload.get("version", -1)))
    except playback.Refused:
        return _refused(r)


@router.post("/playback/started")
async def playback_started(payload: dict = Body(...)):
    """The incoming device plays (or is ready, for a pause): it becomes active and the old one stops."""
    _require_library()
    r = _room()
    try:
        return playback.started(r, str(payload.get("device") or ""), payload)
    except playback.Refused:
        return _refused(r)


@router.post("/playback/transfer")
async def playback_transfer(payload: dict = Body(...)):
    """Ask another device to take over (choosing it in the device list)."""
    _require_library()
    r = _room()
    try:
        return playback.transfer(r, str(payload.get("device") or ""), str(payload.get("target") or ""), int(payload.get("version", -1)))
    except playback.Refused:
        return _refused(r)


@router.post("/playback/send")
async def playback_send(payload: dict = Body(...)):
    """Send what plays to a device with its own player (`target`), which goes on by itself; here it is paused."""
    _require_library()
    return {"ok": await playback.send(_room(), str(payload.get("device") or ""), str(payload.get("target") or ""), payload)}


@router.post("/playback/control")
async def playback_control_press(payload: dict = Body(...)):
    """A press for a device with its own player (`target`) from the one controlling it: `do` and what belongs to it."""
    _require_library()
    return {"ok": playback_control.press(_room(), str(payload.get("device") or ""), str(payload.get("target") or ""), payload)}


@router.post("/playback/controlled")
async def playback_controlled(payload: dict = Body(...)):
    """What a controlled device plays, for those controlling it. `watched`: how many are there."""
    _require_library()
    return {"watched": playback_control.state(_room(), str(payload.get("device") or ""), payload)}


@router.post("/playback/received")
async def playback_received(payload: dict = Body(...)):
    """The answer of the device the music was sent to: it plays (`ok`) or could not."""
    _require_library()
    playback.received(_room(), str(payload.get("id") or ""), bool(payload.get("ok")))
    return {"ok": True}


@router.post("/playback/close")
async def playback_close(payload: dict = Body(...)):
    """The player was closed on a device: closed on all of them."""
    _require_library()
    return playback.close(_room(), str(payload.get("device") or ""))


@router.post("/playback/cancel")
async def playback_cancel(payload: dict = Body(...)):
    """The incoming device could not play: the music stays where it was."""
    _require_library()
    return playback.cancel(_room(), str(payload.get("device") or ""))
