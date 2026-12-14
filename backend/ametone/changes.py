"""What changed in the library list since a page last had it (docs/plan.md 36, owner 2026-12-11).

`GET /library` answers with `rev`. Sent back as `?since=<rev>`, the answer holds only the rows that changed since then
and the ids that went (`removed`). Nothing on the write side has to remember to count: every list request compares each
row (exactly as it is sent, with its plays, Favorites, listening and picture) with what was sent before, per account,
and a row that differs gets the next revision. So any change shows, whatever made it (an edit, a play, Stats' 30-day
count moving on, a picture seen for the first time).

A revision is "<process id>.<number>": after a restart the numbers start over under a new id, and an old one gets the
full list once. An older server ignores `since` and always sends the full list; the page then simply replaces its list.
"""
from __future__ import annotations

import hashlib
import json
import secrets
import threading
from typing import Optional

_EPOCH = secrets.token_hex(4)
_lock = threading.Lock()
# account id -> {"n": last revision, "rows": {row id: (fingerprint, revision)}, "gone": {row id: revision}}
_state: dict[str, dict] = {}


def _print(row: dict) -> bytes:
    return hashlib.blake2b(json.dumps(row, sort_keys=True, default=str).encode(), digest_size=8).digest()


def answer(uid: str, items: list[dict], since: Optional[str]) -> dict:
    """The /library answer for these rows: only what changed after `since` when it is a revision of this run, else all."""
    with _lock:
        st = _state.setdefault(uid, {"n": 0, "rows": {}, "gone": {}})
        rev = st["n"] + 1
        rows, gone = st["rows"], st["gone"]
        seen = set()
        changed = False
        for it in items:
            i = it.get("id")
            seen.add(i)
            fp = _print(it)
            old = rows.get(i)
            if old is None or old[0] != fp:
                rows[i] = (fp, rev)
                gone.pop(i, None)
                changed = True
        for i in [i for i in rows if i not in seen]:
            del rows[i]
            gone[i] = rev
            changed = True
        if changed:
            st["n"] = rev
        now = st["n"]
        n = _since(since)
        if n is None or n > now:
            return {"items": items, "rev": f"{_EPOCH}.{now}"}
        return {
            "items": [it for it in items if rows[it.get("id")][1] > n],
            "removed": [i for i, r in gone.items() if r > n],
            "rev": f"{_EPOCH}.{now}",
            "since": since,
        }


def _since(since: Optional[str]) -> Optional[int]:
    if not since or "." not in since:
        return None
    epoch, _, n = since.partition(".")
    if epoch != _EPOCH or not n.isdigit():
        return None
    return int(n)


def merge(full: dict, part: dict) -> dict:
    """A full /library answer with a `since` answer applied (remote mode keeps the full list and asks for changes)."""
    if "removed" not in part:
        return part
    out = {it.get("id"): it for it in full.get("items", [])}
    for i in part.get("removed", []):
        out.pop(i, None)
    new = []
    for it in part.get("items", []):
        if it.get("id") in out:
            out[it.get("id")] = it
        else:
            new.append(it)
    return {"items": new + list(out.values()), "rev": part.get("rev")}
