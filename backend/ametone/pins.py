"""Browse groups pinned to the Library sidebar: [{"field": "album", "value": "Tidal"}, ...] in the user's order.

One document next to the library (`.ametone/pins.json`, written through writeback.py), so every device shows the
same sidebar. Proxied in remote mode like the rest of the library.
"""
import json
import os
import threading
from typing import Optional

MAX = 100
_path: Optional[str] = None
_lock = threading.Lock()


def configure(library_dir: Optional[str]) -> None:
    global _path
    _path = os.path.join(library_dir, ".ametone", "pins.json") if library_dir else None


def load() -> list:
    from . import accounts, writeback
    if not accounts.is_primary():  # another account's own pins (accounts.py)
        return clean(accounts.get("pins") or [])
    if not _path:
        return []
    try:
        data = json.loads(writeback.read_text(_path) or "[]")
    except ValueError:
        return []
    return clean(data)


def clean(items) -> list:
    out, seen = [], set()
    for it in items if isinstance(items, list) else []:
        if not isinstance(it, dict):
            continue
        field, value = str(it.get("field") or "").strip(), str(it.get("value") or "").strip()
        if not field or not value or len(field) > 40 or len(value) > 200 or (field, value) in seen:
            continue
        seen.add((field, value))
        out.append({"field": field, "value": value})
    return out[:MAX]


def save(items) -> list:
    from . import accounts, writeback
    data = clean(items)
    if not accounts.is_primary():
        accounts.put("pins", data)
        return data
    if not _path:
        raise ValueError("Pins need a library.")
    with _lock:
        writeback.write_json(_path, data, indent=1)
    return data
