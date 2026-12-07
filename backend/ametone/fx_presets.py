"""
Saved effect presets: the user's EQ profiles and Looks (whole effect combinations), plus the Looks row order and
the built-in Looks the user hid. One small JSON document, replaced as a whole on every change (the UI holds it).

Stored next to the library (`<save dir>/.ametone/fx_presets.json`) so it survives a wiped cache; a backend without
a library keeps it in its cache root. A remote-library backend passes `/fx-presets` to the owner (remote.PROXIED).
"""
from __future__ import annotations

import json
import os
import threading
from typing import Optional


MAX_ITEMS = 100
MAX_NAME = 40
MAX_KEYS = 60
_lock = threading.Lock()
_path: Optional[str] = None


def configure(library_dir: Optional[str], cache_root: str) -> None:
    global _path
    base = os.path.join(library_dir, ".ametone") if library_dir else cache_root
    _path = os.path.join(base, "fx_presets.json")


def empty() -> dict:
    return {"eq": [], "looks": [], "looks_order": [], "looks_hidden": []}


def load() -> dict:
    from . import accounts, writeback
    if not accounts.is_primary():  # another account's own presets (accounts.py)
        try:
            return clean(accounts.get("fx_presets") or empty())
        except PresetError:
            return empty()
    text = writeback.read_text(_path) if _path else None
    if text is None:
        return empty()
    try:
        return clean(json.loads(text))
    except (OSError, ValueError, PresetError):
        return empty()


class PresetError(ValueError):
    pass


def _name(v) -> str:
    if not isinstance(v, str) or not v.strip():
        raise PresetError("Every preset needs a name.")
    v = " ".join(v.split())
    if len(v) > MAX_NAME:
        raise PresetError(f"Names are at most {MAX_NAME} characters.")
    return v


def _num(v, lo: float, hi: float) -> float:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise PresetError("Values must be numbers.")
    return float(min(hi, max(lo, v)))


def _unique(items: list, what: str) -> list:
    seen = set()
    for it in items:
        k = it["name"].lower()
        if k in seen:
            raise PresetError(f'Two {what} are named "{it["name"]}".')
        seen.add(k)
    return items


def _names(v) -> list:
    if not isinstance(v, list):
        return []
    return [_name(x) for x in v[:MAX_ITEMS * 2] if isinstance(x, str) and x.strip()]


def clean(doc) -> dict:
    """Validate a whole document; raises PresetError with a message for the UI."""
    if not isinstance(doc, dict):
        raise PresetError("Expected an object.")
    eq, looks = doc.get("eq") or [], doc.get("looks") or []
    if not isinstance(eq, list) or not isinstance(looks, list) or len(eq) > MAX_ITEMS or len(looks) > MAX_ITEMS:
        raise PresetError(f"At most {MAX_ITEMS} profiles and {MAX_ITEMS} Looks.")
    out_eq = []
    for p in eq:
        if not isinstance(p, dict) or not isinstance(p.get("bands"), list) or len(p["bands"]) != 5:
            raise PresetError("An EQ profile has five band gains.")
        out_eq.append({"name": _name(p.get("name")), "bands": [_num(g, -12, 12) for g in p["bands"]],
                       "sub": _num(p.get("sub", 0), 0, 100), "air": _num(p.get("air", 0), 0, 100)})
    out_looks = []
    for lk in looks:
        values = lk.get("values") if isinstance(lk, dict) else None
        if not isinstance(values, dict) or len(values) > MAX_KEYS:
            raise PresetError("A Look holds a set of effect values.")
        kept = {}
        for k, v in values.items():
            if not isinstance(k, str) or len(k) > 40 or not k.isalnum():
                raise PresetError("A Look has an unknown setting.")
            if v is not None and not isinstance(v, (str, int, float, bool)):
                raise PresetError("A Look has an unknown setting.")
            kept[k] = v[:40] if isinstance(v, str) else v
        out_looks.append({"name": _name(lk.get("name")), "values": kept})
    return {"eq": _unique(out_eq, "EQ profiles"), "looks": _unique(out_looks, "Looks"),
            "looks_order": _names(doc.get("looks_order")), "looks_hidden": _names(doc.get("looks_hidden"))}


def save(doc) -> dict:
    data = clean(doc)
    from . import accounts, writeback
    if not accounts.is_primary():
        accounts.put("fx_presets", data)
        return data
    if not _path:
        raise PresetError("Presets are not available here.")
    with _lock:
        writeback.write_json(_path, data, indent=1, mode=0o600)
    return data
