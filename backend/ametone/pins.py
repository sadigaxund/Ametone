"""Browse groups pinned to the sidebar, in the user's order: [{"field", "value"}] in .ametone/pins.json."""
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
    return clean(writeback.read_json(_path, lambda d: isinstance(d, list)) or [])


def clean(items, most: int = MAX) -> list:
    out, seen = [], set()
    for it in items if isinstance(items, list) else []:
        if not isinstance(it, dict):
            continue
        field, value = str(it.get("field") or "").strip(), str(it.get("value") or "").strip()
        if not field or not value or len(field) > 40 or len(value) > 200 or (field, value) in seen:
            continue
        seen.add((field, value))
        out.append({"field": field, "value": value})
    return out[:most]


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
