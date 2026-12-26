"""The last saves of a track's details, cut and effects (LIB-76), newest first in its sidecar: when, by whom or by what,
and each changed value before and after."""
from datetime import UTC, datetime

from . import merge

KEEP = 10
ONE_SAVE_S = 180  # the editor saves the details, then rebuilds the file: one entry
_FIELDS = ("title", "subtitle", "artists", "albums", "genres", "year")


def _tags(meta: dict) -> dict:
    """{name in lower case: (name, [values])}"""
    delim = meta.get("delimiter") or "|"
    out = {}
    for t in meta.get("custom_tags") or []:
        key, v = str(t.get("key") or "").strip(), t.get("value")
        if key:
            out[key.lower()] = (key, [str(x).strip() for x in (v if isinstance(v, list) else str(v or "").split(delim)) if str(x).strip()])
    return out


def changes(old: dict, new: dict) -> list:
    """[{field, old, new}] between two sets of details as a sidecar keeps them; a custom tag's field is `custom:<name>`."""
    out = []
    old, new = ({**m, "albums": m.get("albums") or ([m["album"]] if m.get("album") else [])} for m in (old, new))
    for f in _FIELDS:
        a, b = merge._norm(old.get(f)), merge._norm(new.get(f))
        if a != b and (a or b):
            out.append({"field": f, "old": a, "new": b})
    a, b = _tags(old), _tags(new)
    for k in [*a, *(k for k in b if k not in a)]:
        was, now = a.get(k, ("", []))[1], b.get(k, ("", []))[1]
        if was != now:
            out.append({"field": f"custom:{(b.get(k) or a[k])[0]}", "old": was, "new": now})
    return out


def note(sidecar: dict, what: list, who: str, how: str = "", at=None, same_save: bool = False) -> None:
    """Put one save on top. `same_save`: it goes with the save just made, if there is one."""
    if not what:
        return
    rows = list(sidecar.get("history") or [])
    now = merge.utc(at) or datetime.now(UTC)
    first = rows[0] if rows else None
    if same_save and first and first.get("by") == who and not first.get("how") and (now - (merge.utc(first.get("at")) or now)).total_seconds() < ONE_SAVE_S \
            and not {w["field"] for w in what} & {w["field"] for w in first["what"]}:
        rows[0] = {**first, "what": [*first["what"], *what]}
    else:
        rows.insert(0, {"at": now.isoformat(), "by": who, "how": how, "what": what})
    sidecar["history"] = rows[:KEEP]


def cut_of(effects: dict) -> list:
    return [effects.get("start_time") or 0, effects.get("end_time")]


def sound_changes(old: dict, new: dict) -> list:
    """What a rebuild of the file changed: the cut and the effects."""
    out = []
    if cut_of(old) != cut_of(new):
        out.append({"field": "cut", "old": cut_of(old), "new": cut_of(new)})
    skip = ("start_time", "end_time")
    a, b = ({k: v for k, v in e.items() if k not in skip} for e in (old, new))
    if a != b:
        out.append({"field": "effects", "old": a, "new": b})
    return out


def shown(sidecar: dict) -> list:
    """For the page: with the account's name in place of its id."""
    from . import auth
    names = {u["id"]: u.get("name") or "" for u in auth.users()} if auth.enabled() else {}
    return [{"at": r["at"], "who": r.get("how") or names.get(r.get("by") or "", ""), "what": r["what"]} for r in sidecar.get("history") or []]
