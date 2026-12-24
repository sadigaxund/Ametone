"""Shared playback across devices, one room per account, in memory: the active device makes the sound and reports;
the others show it and take over on a control. `version` refuses a take based on an older state (409)."""
import asyncio
import json
import secrets
import time
from typing import Callable, Optional

HANDOVER_S = 8.0      # an incoming device that does not start within this keeps the old one playing
GONE_S = 25.0         # a device without a stream for this long is gone (its page tries again after 1, 3, 8 and 18 s)
SILENT_S = 45.0       # the active device, playing, without reports for this long (it reports every 15 s) is not answering
STALE_S = 3600.0      # nothing played for this long: a device that opens shows its own last track (`stale`)
SEND_S = 9.0          # a device that was sent music must play within this
PING_S = 15.0

STATE_KEYS = ("track_id", "pos", "order", "queue", "playing", "shuffle", "repeat", "label", "duration", "position")


class Room:
    """One account's shared playback."""

    def __init__(self):
        self.state: dict = {"version": 0, "active": None, "incoming": None, "ask": None, "at": 0.0, "position": 0.0,
                            "playing": False, "track_id": None, "pos": 0, "order": [], "queue": [], "shuffle": False,
                            "repeat": "off", "label": "", "duration": 0.0, "list_version": 0, "closed": None, "pressed": 0.0,
                            "played_at": 0.0}
        self.list: list = []
        self.devices: dict = {}
        self.streams: dict = {}    # open events streams: asyncio.Queue -> device id
        self.alone: dict = {}      # the same for devices with their own player (queue -> {id, name, kind, takes, controls}): they hear only what `tell`, `send` and playback_control.py send
        self.driven: dict = {}     # such a device -> the ids of those controlling it (playback_control.py)
        self.sending: dict = {}    # music on its way to such a device: id -> Future
        self.last_online: Optional[tuple] = None


_rooms: dict = {}  # account id ("" without sign-in) -> Room
_watch: Optional[asyncio.Task] = None


def room(account: Optional[str]) -> Room:
    return _rooms.setdefault(account or "", Room())


class Refused(Exception):
    """A command that does not apply (stale version, not the active device); carries the current state."""


def _now() -> float:
    return time.time()


def _ping() -> str:
    """An event, so the page hears that the connection is alive; its time tells a page that slept how old a message is."""
    return f"event: ping\ndata: {json.dumps({'now': _now()})}\n\n"


def _online(r: Room, dev_id: Optional[str]) -> bool:
    d = r.devices.get(dev_id or "")
    if not d or d["streams"] <= 0 and _now() - d["seen"] > GONE_S:
        return False
    if dev_id == r.state["active"] and r.state["playing"] and _now() - d.get("reported", 0) > SILENT_S:
        return False  # connected, but no reports while it should be playing: not answering
    return True


def snapshot(r: Room) -> dict:
    """The state every device sees (without the play list itself)."""
    devices = [{"id": k, "name": d["name"], "kind": d["kind"], "online": _online(r, k)} for k, d in r.devices.items()]
    s = r.state
    sounding = s["playing"] and _online(r, s["active"])  # one that vanished while playing is not playing
    stale = bool(s["track_id"]) and not sounding and _now() - (s["played_at"] or s["at"]) > STALE_S
    # Devices with their own player that take music sent to them; the newest stream of each.
    apart = {d["id"]: {"id": d["id"], "name": d["name"], "kind": d["kind"], "controls": d["controls"]} for d in r.alone.values() if d["takes"]}
    return {**s, "now": _now(), "devices": devices, "stale": stale, "apart": list(apart.values())}


def _broadcast(r: Room) -> None:
    msg = json.dumps(snapshot(r))
    for q in list(r.streams):
        q.put_nowait(msg)


def tell(event: str, data: Callable[[str], dict]) -> None:
    """Send every open page something that is not about playback, as an event of its own name (pages that do not know
    it ignore it). `data(account)`: what that account's pages get."""
    for uid, r in list(_rooms.items()):
        for q in [*r.streams, *r.alone]:
            q.put_nowait((event, json.dumps(data(uid))))


def _bump(r: Room) -> None:
    r.state["version"] += 1


def _seen(r: Room, device: str, name: str = "", kind: str = "") -> dict:
    d = r.devices.setdefault(device, {"name": name or "Device", "kind": kind or "browser", "streams": 0, "seen": _now()})
    if name:
        d["name"] = name[:60]
    if kind:
        d["kind"] = kind[:20]
    d["seen"] = _now()
    return d


def get_list(r: Room) -> dict:
    return {"list_version": r.state["list_version"], "list": r.list}


def report(r: Room, device: str, data: dict) -> dict:
    """The active device says what it plays (every 15 s and on every change)."""
    _seen(r, device)
    if device != r.state["active"]:
        raise Refused()
    _apply(r, data)
    r.devices[device]["reported"] = _now()
    _broadcast(r)
    return snapshot(r)


def _apply(r: Room, data: dict) -> None:
    was_playing = r.state["playing"]
    for k in STATE_KEYS:
        if k in data:
            r.state[k] = data[k]
    if isinstance(data.get("pressed"), (int, float)):
        r.state["pressed"] = min(float(data["pressed"]), _now())  # when Play was last pressed there
    if "position" in data:
        r.state["at"] = _now()
    if was_playing or r.state["playing"]:
        r.state["played_at"] = _now()  # it played until now
    if isinstance(data.get("list"), list):
        r.list = [str(x) for x in data["list"]][:20000]
        r.state["list_version"] += 1
    if data.get("track_id"):
        r.state["closed"] = None  # something plays again


def take(r: Room, device: str, version: int) -> dict:
    """A device wants to make the sound. Refused when the device's view is stale."""
    _seen(r, device)
    if version != r.state["version"]:
        raise Refused()
    if device == r.state["active"]:
        return snapshot(r)
    r.state["incoming"] = {"device": device, "since": _now()}
    if (r.state["ask"] or {}).get("device") == device:
        r.state["ask"] = None
    _bump(r)
    _broadcast(r)
    _ensure_watch()
    return snapshot(r)


def started(r: Room, device: str, data: dict) -> dict:
    """The incoming device plays (or, for a pause, is ready): it becomes the active one; the old one stops."""
    _seen(r, device)
    inc = r.state["incoming"]
    if not inc or inc["device"] != device:
        raise Refused()
    r.state["active"], r.state["incoming"] = device, None
    _apply(r, {"pressed": _now(), **data})
    r.devices[device]["reported"] = _now()
    _bump(r)
    _broadcast(r)
    return snapshot(r)


def transfer(r: Room, device: str, target: str, version: int) -> dict:
    """Ask another device to take over (the device list: "play on Desktop"). The target does the handover itself."""
    _seen(r, device)
    if version != r.state["version"] or target not in r.devices or target == r.state["active"]:
        raise Refused()
    r.state["ask"] = {"device": target, "since": _now(), "by": device}
    _broadcast(r)
    _ensure_watch()
    return snapshot(r)


def close(r: Room, device: str) -> dict:
    """Close the player on every device (the phone's island swiped away): no track, nothing queued,
    and `closed` set, so the device making the sound stops and one that starts later does not bring the track back."""
    _seen(r, device)
    r.state.update(track_id=None, playing=False, pos=0, order=[], queue=[], label="", duration=0.0, position=0.0,
                   at=_now(), closed=_now(), pressed=_now(), incoming=None, ask=None)
    r.list = []
    r.state["list_version"] += 1
    _bump(r)
    _broadcast(r)
    return snapshot(r)


def leave(r: Room, device: str) -> None:
    """A device takes its own player: it goes from the list, and what it played here stands still."""
    if r.devices.pop(device, None) is None:
        return
    s = r.state
    if s["active"] == device:
        if s["playing"]:
            s.update(position=s["position"] + _now() - s["at"], at=_now())
        s.update(active=None, playing=False)
    if (s["incoming"] or {}).get("device") == device:
        s["incoming"] = None
    if (s["ask"] or {}).get("device") == device:
        s["ask"] = None
    _bump(r)
    _broadcast(r)


def _let_go(r: Room, device: str) -> None:
    """The active device gave no sign of life for an hour: it is forgotten, and its music stands still where it last was."""
    r.devices.pop(device, None)
    r.state.update(active=None, playing=False)
    _bump(r)


def cancel(r: Room, device: str) -> dict:
    """The incoming device could not play: the old device keeps the music."""
    inc = r.state["incoming"]
    if inc and inc["device"] == device:
        r.state["incoming"] = None
        _bump(r)
        _broadcast(r)
    return snapshot(r)


def _ensure_watch() -> None:
    global _watch
    if _watch is None or _watch.done():
        _watch = asyncio.get_event_loop().create_task(_watchdog())


def _tick(r: Room) -> None:
    changed = False
    inc = r.state["incoming"]
    if inc and _now() - inc["since"] > HANDOVER_S:
        r.state["incoming"] = None
        _bump(r)
        changed = True
    ask = r.state["ask"]
    if ask and _now() - ask["since"] > HANDOVER_S:
        r.state["ask"] = None  # the asked device did not answer
        changed = True
    for k in [k for k, d in r.devices.items() if d["streams"] <= 0 and _now() - d["seen"] > GONE_S * 3 and k != r.state["active"]]:
        r.devices.pop(k, None)
        changed = True
    act = r.devices.get(r.state["active"] or "")
    if act and not _online(r, r.state["active"]) and _now() - act["seen"] > STALE_S:
        _let_go(r, r.state["active"])
        changed = True
    online = tuple(_online(r, k) for k in r.devices)
    if online != r.last_online:
        r.last_online, changed = online, True
    if changed:
        _broadcast(r)


async def _watchdog() -> None:
    """Handover timeouts, gone devices, and the 'not answering' flag (sent as a change), in every room."""
    while True:
        await asyncio.sleep(1.0)
        for r in list(_rooms.values()):
            _tick(r)


def alone_queue(r: Room, target: str, can: str) -> Optional[asyncio.Queue]:
    """The newest stream of a device with its own player that `can` do this ("takes", "controls")."""
    return next((q for q, d in reversed(list(r.alone.items())) if d["id"] == target and d[can]), None)


async def send(r: Room, device: str, target: str, data: dict) -> bool:
    """Give a device with its own player what plays here: track, position, list, queue. `data` is the sender's own player;
    without it the shared one is sent. `quiet`: a target that plays already goes on with its own. Once the target plays, the shared player is paused. False: it did not start."""
    q = alone_queue(r, target, "takes")
    s = r.state
    pos = s["position"] + (_now() - s["at"] if s["playing"] else 0)
    music = {**{k: s[k] for k in STATE_KEYS}, "position": pos, "list": r.list, **{k: data[k] for k in (*STATE_KEYS, "list") if k in data}}
    if q is None or not music["track_id"]:
        return False
    key = secrets.token_hex(8)
    done = r.sending[key] = asyncio.get_running_loop().create_future()
    q.put_nowait(("music", json.dumps({**music, "id": key, "quiet": bool(data.get("quiet")), "now": _now()})))
    try:
        ok = await asyncio.wait_for(done, timeout=SEND_S)
    except asyncio.TimeoutError:
        ok = False
    finally:
        r.sending.pop(key, None)
    if ok and s["active"]:
        for x in list(r.streams):
            x.put_nowait(("pause", json.dumps({"device": s["active"]})))
    return ok


def received(r: Room, key: str, ok: bool) -> None:
    """The device the music was sent to plays it, or could not."""
    f = r.sending.get(key)
    if f and not f.done():
        f.set_result(ok)


async def events_alone(r: Room, device: str, disconnected, name: str = "", kind: str = "", takes: bool = False, controls: bool = False):
    """The stream of a device with its own player: no playback state, only the library's news and the ping."""
    leave(r, device)
    q: asyncio.Queue = asyncio.Queue()
    r.alone[q] = {"id": device, "name": (name or "Device")[:60], "kind": (kind or "browser")[:20], "takes": takes, "controls": controls}
    if r.driven.get(device):
        q.put_nowait(("control", json.dumps({"do": "hello"})))  # controlled before its connection broke: it says what it plays
    _broadcast(r)  # the others can send it music now
    try:
        yield _ping()
        while True:
            try:
                name, text = await asyncio.wait_for(q.get(), timeout=PING_S)
                yield f"event: {name}\ndata: {text}\n\n"
            except asyncio.TimeoutError:
                if await disconnected():
                    break
                yield _ping()
    finally:
        r.alone.pop(q, None)
        _broadcast(r)


async def events(r: Room, device: str, name: str, kind: str, disconnected):
    """Server-sent events: the state now, then every change, and a ping. `disconnected()` is the request's check."""
    d = _seen(r, device, name, kind)
    d["streams"] += 1
    q: asyncio.Queue = asyncio.Queue()
    r.streams[q] = device
    _ensure_watch()
    _broadcast(r)  # everyone sees the new device
    try:
        yield f"event: state\ndata: {json.dumps(snapshot(r))}\n\n"
        yield _ping()
        while True:
            try:
                msg = await asyncio.wait_for(q.get(), timeout=PING_S)
                name, text = msg if isinstance(msg, tuple) else ("state", msg)
                yield f"event: {name}\ndata: {text}\n\n"
            except asyncio.TimeoutError:
                if await disconnected():
                    break
                yield _ping()
    finally:
        r.streams.pop(q, None)
        d["streams"] -= 1
        d["seen"] = _now()
        _broadcast(r)
