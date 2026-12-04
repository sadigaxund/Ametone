"""
Changes a device made while the server was away (docs/plan.md 9b, "Server away"), merged on reconnect.

Tags, per field: an edit carries `base`, the values the device started from. A field the device did not change
keeps the server's current value; a field both sides changed keeps the server's value too, and is reported back
(`kept_server`) so the device can say which edits were not applied. Each custom tag is its own field.

Favorites: a change carries `at` (when it was made); one older than the server's last change of that track is
ignored (the latest change wins).
"""
from datetime import datetime

# Payload field -> the library item's field.
FIELDS = {"title": "title", "subtitle": "subtitle", "artists": "artists", "albums": "albums", "album": "album",
          "genres": "genres", "year": "year"}


def _norm(v):
    if isinstance(v, (list, tuple)):
        return [str(x).strip() for x in v if str(x).strip()]
    if v is None:
        return ""
    return str(v).strip()


def _custom(item_or_tags) -> dict:
    if isinstance(item_or_tags, dict):
        return {str(k).strip().lower(): (str(k).strip(), _norm(v)) for k, v in item_or_tags.items() if str(k).strip()}
    return {str(t.get("key") or "").strip().lower(): (str(t.get("key") or "").strip(), _norm(t.get("value")))
            for t in item_or_tags or [] if str(t.get("key") or "").strip()}


def merge_edit(current: dict, payload: dict) -> tuple:
    """`payload` with `base` (an offline edit) -> (the payload to apply, names of fields where the server's value was
    kept). Without `base` the payload is returned unchanged."""
    base = payload.get("base")
    if not isinstance(base, dict):
        return payload, []
    out = {k: v for k, v in payload.items() if k != "base"}
    kept = []
    for f, cur_key in FIELDS.items():
        if f not in out or f not in base:
            continue
        mine, was, now = _norm(out[f]), _norm(base[f]), _norm(current.get(cur_key))
        if mine == was:
            del out[f]                      # not changed here: the server's value stays
        elif now != was and now != mine:
            del out[f]                      # changed on both sides: the server's value stays, and the device is told
            kept.append(f)
    if "custom_tags" in out and "custom_tags" in base:
        mine, was = _custom(out["custom_tags"]), _custom(base["custom_tags"])
        now = _custom(current.get("custom_fields") or {})
        merged = dict(now)
        for k in set(mine) | set(was):
            m, w, n = mine.get(k), was.get(k), now.get(k)
            mv, wv, nv = (m or ("", ""))[1], (w or ("", ""))[1], (n or ("", ""))[1]
            if mv == wv:
                continue                    # not changed here
            if nv != wv and nv != mv:
                kept.append(f"custom:{(m or w or n)[0]}")
                continue
            if m and mv != "":
                merged[k] = m
            else:
                merged.pop(k, None)
        out["custom_tags"] = [{"key": key, "value": val} for key, val in merged.values()]
    return out, kept


def newer(server_at: str | None, at: str | None) -> bool:
    """Is the server's change (`server_at`) later than this one (`at`)? Unknown times never win."""
    if not server_at or not at:
        return False
    try:
        a = datetime.fromisoformat(server_at)
        b = datetime.fromisoformat(at)
        if (a.tzinfo is None) != (b.tzinfo is None):
            a, b = a.replace(tzinfo=None), b.replace(tzinfo=None)
        return a > b
    except ValueError:
        return False
