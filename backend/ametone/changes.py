"""What changed in the library list since a page last had it: `?since=<rev>` answers the changed rows and the ids that
went, found by comparing every row as sent. A rev is "<process id>.<n>": after a restart the whole list goes once."""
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
