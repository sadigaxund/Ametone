"""
Shared playback across devices (docs/shared-playback-design.md), held by the library owner.

One playback for every open Ametone: the active device makes the sound and reports what it plays; every other device
shows the same player and takes over when one of its player controls is used. The server is the judge of who is
active and runs the handover; it does not interpret player commands (the device that takes over works out the new
state itself and reports it once it plays).

- state: track, play list (by version, fetched apart), order, position, queue, playing, shuffle, repeat, label; the
  position is `position` at server time `at`
- active: the device making the sound; incoming: a device taking over (until it reports `started`, at most 8 s)
- version: bumped on every change of active/incoming; a `take` based on an older version is refused (409), so two
  devices can never both believe they are active
- devices: id -> name, kind, connected streams, last seen, last report (online = connected, and reporting while it plays)

In memory only: a restart forgets it like a paused player.
"""
import asyncio
import json
import time
from typing import Optional

HANDOVER_S = 8.0      # an incoming device that does not start within this keeps the old one playing
GONE_S = 20.0         # a device without a stream (or, while active and playing, without reports) for this long is gone
PING_S = 15.0

STATE_KEYS = ("track_id", "pos", "order", "queue", "playing", "shuffle", "repeat", "label", "duration", "position")

_state: dict = {"version": 0, "active": None, "incoming": None, "ask": None, "at": 0.0, "position": 0.0, "playing": False,
                "track_id": None, "pos": 0, "order": [], "queue": [], "shuffle": False, "repeat": "off", "label": "",
                "duration": 0.0, "list_version": 0}
_list: list = []
_devices: dict = {}
_streams: set = set()     # asyncio.Queue per open events stream
_watch: Optional[asyncio.Task] = None


class Refused(Exception):
    """A command that does not apply (stale version, not the active device); carries the current state."""


def _now() -> float:
    return time.time()


def _online(dev_id: Optional[str]) -> bool:
    d = _devices.get(dev_id or "")
    if not d or d["streams"] <= 0 and _now() - d["seen"] > GONE_S:
        return False
    if dev_id == _state["active"] and _state["playing"] and _now() - d.get("reported", 0) > GONE_S:
        return False  # connected, but no reports while it should be playing: not answering
    return True


def snapshot() -> dict:
    """The state every device sees (without the play list itself)."""
    devices = [{"id": k, "name": d["name"], "kind": d["kind"], "online": _online(k)} for k, d in _devices.items()]
    return {**_state, "now": _now(), "devices": devices}


def _broadcast() -> None:
    msg = json.dumps(snapshot())
    for q in list(_streams):
        q.put_nowait(msg)


def _bump() -> None:
    _state["version"] += 1


def _seen(device: str, name: str = "", kind: str = "") -> dict:
    d = _devices.setdefault(device, {"name": name or "Device", "kind": kind or "browser", "streams": 0, "seen": _now()})
    if name:
        d["name"] = name[:60]
    if kind:
        d["kind"] = kind[:20]
    d["seen"] = _now()
    return d


def get_list() -> dict:
    return {"list_version": _state["list_version"], "list": _list}


def report(device: str, data: dict) -> dict:
    """The active device says what it plays (every 5 s and on every change)."""
    _seen(device)
    if device != _state["active"]:
        raise Refused()
    _apply(data)
    _devices[device]["reported"] = _now()
    _broadcast()
    return snapshot()


def _apply(data: dict) -> None:
    global _list
    for k in STATE_KEYS:
        if k in data:
            _state[k] = data[k]
    if "position" in data:
        _state["at"] = _now()
    if isinstance(data.get("list"), list):
        _list = [str(x) for x in data["list"]][:20000]
        _state["list_version"] += 1


def take(device: str, version: int) -> dict:
    """A device wants to make the sound. Refused when the device's view is stale."""
    _seen(device)
    if version != _state["version"]:
        raise Refused()
    if device == _state["active"]:
        return snapshot()
    _state["incoming"] = {"device": device, "since": _now()}
    if (_state["ask"] or {}).get("device") == device:
        _state["ask"] = None
    _bump()
    _broadcast()
    _ensure_watch()
    return snapshot()


def started(device: str, data: dict) -> dict:
    """The incoming device plays (or, for a pause, is ready): it becomes the active one; the old one stops."""
    _seen(device)
    inc = _state["incoming"]
    if not inc or inc["device"] != device:
        raise Refused()
    _state["active"], _state["incoming"] = device, None
    _apply(data)
    _devices[device]["reported"] = _now()
    _bump()
    _broadcast()
    return snapshot()


def transfer(device: str, target: str, version: int) -> dict:
    """Ask another device to take over (the device list: "play on Desktop"). The target does the handover itself."""
    _seen(device)
    if version != _state["version"] or target not in _devices or target == _state["active"]:
        raise Refused()
    _state["ask"] = {"device": target, "since": _now(), "by": device}
    _broadcast()
    _ensure_watch()
    return snapshot()


def cancel(device: str) -> dict:
    """The incoming device could not play: the old device keeps the music."""
    inc = _state["incoming"]
    if inc and inc["device"] == device:
        _state["incoming"] = None
        _bump()
        _broadcast()
    return snapshot()


def _ensure_watch() -> None:
    global _watch
    if _watch is None or _watch.done():
        _watch = asyncio.get_event_loop().create_task(_watchdog())


async def _watchdog() -> None:
    """Handover timeouts, gone devices, and the 'not answering' flag (sent as a change)."""
    last = None
    while True:
        await asyncio.sleep(1.0)
        changed = False
        inc = _state["incoming"]
        if inc and _now() - inc["since"] > HANDOVER_S:
            _state["incoming"] = None
            _bump()
            changed = True
        ask = _state["ask"]
        if ask and _now() - ask["since"] > HANDOVER_S:
            _state["ask"] = None  # the asked device did not answer
            changed = True
        for k in [k for k, d in _devices.items() if d["streams"] <= 0 and _now() - d["seen"] > GONE_S * 3 and k != _state["active"]]:
            _devices.pop(k, None)
            changed = True
        online = tuple(_online(k) for k in _devices)
        if online != last:
            last, changed = online, True
        if changed:
            _broadcast()


async def events(device: str, name: str, kind: str, disconnected):
    """Server-sent events: the state now, then every change, and a ping. `disconnected()` is the request's check."""
    d = _seen(device, name, kind)
    d["streams"] += 1
    q: asyncio.Queue = asyncio.Queue()
    _streams.add(q)
    _ensure_watch()
    _broadcast()  # everyone sees the new device
    try:
        yield f"event: state\ndata: {json.dumps(snapshot())}\n\n"
        while True:
            try:
                msg = await asyncio.wait_for(q.get(), timeout=PING_S)
                yield f"event: state\ndata: {msg}\n\n"
            except asyncio.TimeoutError:
                if await disconnected():
                    break
                yield ": ping\n\n"
    finally:
        _streams.discard(q)
        d["streams"] -= 1
        d["seen"] = _now()
        _broadcast()
