"""
Changes a device made while the server was away (docs/plan.md 9b), merged when they arrive.

The last edit wins, per detail, by the time it was made (owner 2026-12-13, SRV-40). An edit carries `base`, the values
the device started from, and `at`, when it was made (or `times`, one per detail). A detail the device did not change
keeps the server's value. One changed on both sides goes to the later change, and the value that lost is kept with the
track (`lost` in the sidecar: the last LOST_MAX per detail), so nothing typed is gone. The sidecar's `edited` holds
when and by whom each detail was last changed. Each custom tag is its own detail ("custom:<key>").

An edit without a time (an app from before 2026-12-14) loses to a server change, as it did then.

Favorites: a change carries `at`; one older than the server's last change of that track is ignored.
"""
from datetime import UTC, datetime, timedelta

# Payload field -> the library item's field.
FIELDS = {"title": "title", "subtitle": "subtitle", "artists": "artists", "albums": "albums", "album": "album",
          "genres": "genres", "year": "year"}
LOST_MAX = 3


def _norm(v):
    if isinstance(v, (list, tuple)):
        return [str(x).strip() for x in v if str(x).strip()]
    if v is None:
        return ""
    return str(v).strip()


def _same(a, b) -> bool:
    """Equal values; a list in another order is the same (the index keeps lists sorted)."""
    a, b = _norm(a), _norm(b)
    return sorted(a) == sorted(b) if isinstance(a, list) and isinstance(b, list) else a == b


def _custom(item_or_tags) -> dict:
    if isinstance(item_or_tags, dict):
        return {str(k).strip().lower(): (str(k).strip(), _norm(v)) for k, v in item_or_tags.items() if str(k).strip()}
    return {str(t.get("key") or "").strip().lower(): (str(t.get("key") or "").strip(), _norm(t.get("value")))
            for t in item_or_tags or [] if str(t.get("key") or "").strip()}


def utc(at, offset: timedelta = timedelta(0)):
    """`at` (ISO text) as a UTC time, moved by `offset` (how far the device's clock is off) and never in the future.
    None when it is missing or unreadable. A time without a zone is UTC."""
    if not at:
        return None
    try:
        t = datetime.fromisoformat(str(at).replace("Z", "+00:00"))
    except ValueError:
        return None
    t = (t if t.tzinfo else t.replace(tzinfo=UTC)).astimezone(UTC) + offset
    return min(t, datetime.now(UTC))


def local(at):
    """A sidecar's `updated_at` (this server's local time, without a zone) as a UTC time, or None."""
    try:
        return datetime.fromisoformat(str(at)).astimezone(UTC) if at else None
    except ValueError:
        return None


def merge_edit(current: dict, payload: dict, sidecar: dict | None = None, who: str = "") -> tuple:
    """`payload` with `base` -> (the payload to apply, the details where the server's value was kept, what goes into
    the sidecar: {"times": {detail: ISO}, "lost": {detail: entry}}). Without `base` the payload comes back as it is,
    with its time (`at`) for every detail it changes."""
    base, at, times = payload.get("base"), utc(payload.get("at")), payload.get("times")
    times = {k: utc(v) for k, v in times.items()} if isinstance(times, dict) else {}
    out = {k: v for k, v in payload.items() if k not in ("base", "at", "times")}
    kept, notes = [], {"times": {}, "lost": {}}
    if at:
        notes["times"]["*"] = at.isoformat()
    if not isinstance(base, dict):
        return out, kept, notes
    sidecar = sidecar or {}
    edited = sidecar.get("edited") or {}

    def mine_wins(name: str, mine, now) -> bool:
        """Both sides changed `name`: is the device's change the later one? Notes the value that lost."""
        t = times.get(name) or at
        e = edited.get(name) or {}
        # A change from before details had their own time: the track's last change is the latest it can have been.
        server = utc(e.get("at")) or local(sidecar.get("updated_at"))
        win = bool(t and (server is None or t >= server))
        value, by, when = (now, e.get("by") or "", server) if win else (mine, who, t)
        notes["lost"][name] = {"value": value, "by": by, "at": when.isoformat() if when else None}
        return win

    def note_time(name: str):
        t = times.get(name) or at
        if t:
            notes["times"][name] = t.isoformat()

    for f, cur_key in FIELDS.items():
        if f not in out or f not in base:
            continue
        mine, was, now = out[f], base[f], current.get(cur_key)
        if _norm(mine) == _norm(was):
            del out[f]                      # not changed here: the server's value stays
        elif not _same(now, was) and not _same(now, mine) and not mine_wins(f, _norm(mine), _norm(now)):
            del out[f]
            kept.append(f)
        else:
            note_time(f)
    # `album` repeats the first of `albums` for older readers: it never undoes what was kept above.
    if "albums" in payload and "albums" not in out:
        out.pop("album", None)
    if "custom_tags" in out and "custom_tags" in base:
        mine, was = _custom(out["custom_tags"]), _custom(base["custom_tags"])
        now = _custom(current.get("custom_fields") or {})
        merged = dict(now)
        for k in set(mine) | set(was):
            m, w, n = mine.get(k), was.get(k), now.get(k)
            mv, wv, nv = (m or ("", ""))[1], (w or ("", ""))[1], (n or ("", ""))[1]
            if mv == wv:
                continue                    # not changed here
            name = f"custom:{k}"
            if nv != wv and nv != mv and not mine_wins(name, mv, nv):
                kept.append(f"custom:{(m or w or n)[0]}")
                continue
            note_time(name)
            if m and mv != "":
                merged[k] = m
            else:
                merged.pop(k, None)
        out["custom_tags"] = [{"key": key, "value": val} for key, val in merged.values()]
    return out, kept, notes


def stamp(sidecar: dict, old: dict, new: dict, who: str, notes: dict | None = None) -> None:
    """Write into the sidecar when each detail that differs between `old` and `new` (metadata as a sidecar keeps it)
    was changed and by whom, and the values that lost (merge_edit's notes)."""
    notes = notes or {}
    times, lost = notes.get("times") or {}, notes.get("lost") or {}
    fallback = times.get("*") or datetime.now(UTC).isoformat()
    edited = dict(sidecar.get("edited") or {})
    for f in ("title", "subtitle", "artists", "albums", "genres", "year"):
        if not _same(old.get(f) or "", new.get(f) or ""):
            edited[f] = {"at": times.get(f) or fallback, "by": who}
    a, b = _custom(old.get("custom_tags")), _custom(new.get("custom_tags"))
    for k in set(a) | set(b):
        if (a.get(k) or ("", ""))[1] != (b.get(k) or ("", ""))[1]:
            edited[f"custom:{k}"] = {"at": times.get(f"custom:{k}") or fallback, "by": who}
    if edited:
        sidecar["edited"] = edited
    if lost:
        all_lost = dict(sidecar.get("lost") or {})
        for k, entry in lost.items():
            # The same value lost again (a change sent twice) is kept once.
            had = [x for x in all_lost.get(k) or [] if (x.get("value"), x.get("by")) != (entry["value"], entry["by"])]
            all_lost[k] = (had + [entry])[-LOST_MAX:]
        sidecar["lost"] = all_lost


def newer(server_at: str | None, at: str | None) -> bool:
    """Is the server's change (`server_at`) later than this one (`at`)? Unknown times never win."""
    a, b = utc(server_at), utc(at)
    return bool(a and b and a > b)
