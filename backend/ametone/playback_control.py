"""A device controls another one that has its own player (Standalone, PLY-46): its presses go there, and that device's
state comes back. Nothing is kept here but who controls whom."""
import json

from .playback import Room, _now, alone_queue


def press(r: Room, device: str, target: str, data: dict) -> bool:
    """Hand a press (or `connect`, `leave`) to the target. False: it is not there."""
    q = alone_queue(r, target, "controls")
    if q is None:
        return False
    drivers = r.driven.setdefault(target, set())
    if data.get("do") == "leave":
        drivers.discard(device)
    else:
        drivers.add(device)
    q.put_nowait(("control", json.dumps({**data, "from": device, "now": _now()})))
    return True


def state(r: Room, device: str, data: dict) -> int:
    """What the controlled device plays, to everyone who controls it and is there. How many those are."""
    here = r.driven.get(device, set()) & set(r.streams.values())
    r.driven[device] = here
    msg = ("controlled", json.dumps({**data, "device": device, "now": _now()}))
    for q, dev in list(r.streams.items()):
        if dev in here:
            q.put_nowait(msg)
    return len(here)
