"""Share links (docs/next-round-design.md, "Share links"; mocks 3-6).

A share is a link to a playlist, Favorites or one track, under /share/<token>/. It is live: it points at the thing,
not a copy, so an edited or rule-based playlist shows its current tracks (rules are evaluated here, as the Library
does in the browser: features/library/rules.ts). Nothing is snapshotted or cached on the server.

Stored next to the library (`.ametone/shares.json`). Each share keeps its own numbers: opens, distinct listeners
(a random id per browser, never an address), seconds listened, plays and hearts per track. Guest hearts count on
the link, never on the owner's Favorites.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from typing import Optional

DURATIONS = {"once": None, "15m": 900, "1h": 3600, "24h": 86400, "7d": 7 * 86400, "forever": None}
GRACE = 15 * 60  # an ended link still serves audio this long, so a listener mid-song hears it out
ONCE_VISIT = 12 * 3600  # a "once" link stays open this long for the browser that opened it
_SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{2,39}$")
_lock = threading.Lock()
_path: Optional[str] = None
_doc: Optional[dict] = None


class ShareError(ValueError):
    pass


def configure(library_dir: Optional[str]) -> None:
    global _path, _doc
    _path = os.path.join(library_dir, ".ametone", "shares.json") if library_dir else None
    _doc = None


def _load() -> dict:
    global _doc
    if _doc is None:
        try:
            with open(_path, encoding="utf-8") as fh:
                _doc = json.load(fh)
        except (OSError, ValueError, TypeError):
            _doc = {}
        _doc.setdefault("shares", [])
    return _doc


def _save() -> None:
    if not _path:
        raise ShareError("Share links need a library.")
    os.makedirs(os.path.dirname(_path), exist_ok=True)
    tmp = _path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(_doc, fh, indent=1)
    os.replace(tmp, _path)


def _public(s: dict) -> dict:
    st = s.get("stats", {})
    return {
        "token": s["token"], "kind": s["kind"], "ref": s["ref"], "title": s.get("title", ""),
        "created": s["created"], "expires": s.get("expires"), "duration": s["duration"], "ended": s.get("ended"),
        "allow_save": s.get("allow_save", False), "show_hearts": s.get("show_hearts", True),
        "state": state(s), "opens": st.get("opens", 0), "listeners": len(st.get("listeners", [])),
        "seconds": round(st.get("seconds", 0)), "plays": st.get("plays", {}), "hearts": st.get("hearts", {}),
    }


def state(s: dict, now: Optional[float] = None) -> str:
    """live, ended (by hand, by time, or a used "once" link past its visit)."""
    now = now or time.time()
    if s.get("ended"):
        return "ended"
    if s.get("expires") and now >= s["expires"]:
        return "ended"
    if s["duration"] == "once" and s.get("visit_at") and now >= s["visit_at"] + ONCE_VISIT:
        return "ended"
    return "live"


def create(kind: str, ref: str, title: str, duration: str, slug: str = "", allow_save: bool = False,
           show_hearts: bool = True) -> dict:
    if kind not in ("playlist", "favorites", "track"):
        raise ShareError("A share is of a playlist, Favorites or a track.")
    if duration not in DURATIONS:
        raise ShareError("Pick how long the link works.")
    slug = (slug or "").strip().lower()
    with _lock:
        doc = _load()
        taken = {s["token"] for s in doc["shares"]}
        if slug:
            if not _SLUG.match(slug):
                raise ShareError("An ending has 3 to 40 letters, digits or dashes.")
            if slug in taken:
                raise ShareError("That ending is already used by another link.")
            token = slug
        else:
            token = secrets.token_urlsafe(6).replace("_", "x").replace("-", "y").lower()
            while token in taken:
                token = secrets.token_urlsafe(6).lower()
        now = int(time.time())
        secs = DURATIONS[duration]
        s = {"token": token, "kind": kind, "ref": ref, "title": str(title or "")[:120], "created": now,
             "duration": duration, "expires": now + secs if secs else None, "allow_save": bool(allow_save),
             "show_hearts": bool(show_hearts), "stats": {}}
        doc["shares"].append(s)
        _save()
        return _public(s)


def list_all() -> list:
    with _lock:
        return [_public(s) for s in sorted(_load()["shares"], key=lambda x: -x["created"])]


def get(token: str) -> Optional[dict]:
    with _lock:
        return next((s for s in _load()["shares"] if s["token"] == token), None)


def update(token: str, *, extend: Optional[str] = None, end: bool = False, allow_save: Optional[bool] = None,
           show_hearts: Optional[bool] = None) -> dict:
    with _lock:
        s = next((s for s in _load()["shares"] if s["token"] == token), None)
        if not s:
            raise ShareError("No such link.")
        if end:
            s["ended"] = int(time.time())
        if extend:
            if extend not in DURATIONS or extend == "once":
                raise ShareError("Extend by 15 min, 1 hour, 24 hours, 7 days or forever.")
            secs = DURATIONS[extend]
            s["duration"] = extend
            s["expires"] = int(time.time()) + secs if secs else None
            s.pop("ended", None)
        if allow_save is not None:
            s["allow_save"] = bool(allow_save)
        if show_hearts is not None:
            s["show_hearts"] = bool(show_hearts)
        _save()
        return _public(s)


def delete(token: str) -> None:
    with _lock:
        doc = _load()
        doc["shares"] = [s for s in doc["shares"] if s["token"] != token]
        _save()


def open_visit(s: dict, visitor: str) -> bool:
    """A guest opens the page. A "once" link belongs to the first browser that opens it. False: not for this one."""
    with _lock:
        st = s.setdefault("stats", {})
        if s["duration"] == "once":
            if s.get("visitor") and s["visitor"] != visitor:
                return False
            if not s.get("visitor"):
                s["visitor"], s["visit_at"] = visitor, int(time.time())
        st["opens"] = st.get("opens", 0) + 1
        if visitor and visitor not in st.setdefault("listeners", []):
            st["listeners"].append(visitor)
        _save()
        return True


def allowed(s: dict, visitor: str, audio: bool = False) -> bool:
    """May this browser use the link now? Audio gets GRACE after the end, so a song in progress plays out."""
    now = time.time()
    if s["duration"] == "once" and s.get("visitor") and s["visitor"] != visitor:
        return False
    if state(s, now) == "live":
        return True
    if not audio:
        return False
    ended_at = s.get("ended") or s.get("expires") or (s.get("visit_at", 0) + ONCE_VISIT)
    return now - ended_at <= GRACE


def note(s: dict, *, seconds: float = 0, play: str = "", heart: str = "", heart_on: bool = True) -> dict:
    with _lock:
        st = s.setdefault("stats", {})
        if seconds:
            st["seconds"] = st.get("seconds", 0) + max(0.0, min(float(seconds), 3600.0))
        if play:
            st.setdefault("plays", {})[play] = st.get("plays", {}).get(play, 0) + 1
        if heart:
            h = st.setdefault("hearts", {})
            h[heart] = max(0, h.get(heart, 0) + (1 if heart_on else -1))
        _save()
        return st


# ---- Which tracks a share holds (live) ----

_KIND = {"year": "number", "duration": "duration", "created_at": "date", "favorite": "bool", "play_count": "number",
         "listened": "duration", "last_played": "date", "skips": "number", "recent_plays": "number"}
_UNIT_DAYS = {"d": 1, "w": 7, "m": 30}
_NUMERIC_SORT = {"year", "duration", "play_count", "listened", "skips", "recent_plays"}


def _custom(it: dict, key: str) -> str:
    v = (it.get("custom_fields") or {}).get(key)
    return " ".join(v) if isinstance(v, list) else (v or "")


def _text(it: dict, field: str) -> str:
    """filter.ts fieldText."""
    if field == "title":
        return it.get("title") or ""
    if field == "artist":
        return " ".join(it.get("artists") or [])
    if field == "genre":
        return " ".join(it.get("genres") or [])
    if field == "album":
        return " ".join(it.get("albums") or [it.get("album") or ""])
    if field in ("year", "duration"):
        return "" if it.get(field) is None else str(it[field])
    if field in ("created_at", "last_played"):
        return it.get(field) or ""
    if field in ("play_count", "listened", "skips", "recent_plays"):
        return str(it.get(field) or 0)
    if field == "favorite":
        return "true" if it.get("favorite") else ""
    if field == "composer":
        return _custom(it, "Composer") or _custom(it, "composer")
    return _custom(it, field)


def _date_ms(v) -> Optional[float]:
    if not v:
        return None
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00").replace(" ", "T"))
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return d.timestamp() * 1000
    except ValueError:
        return None


def _match(it: dict, f: dict) -> bool:
    """rules.ts matchRule."""
    op, field, value = f.get("op"), f.get("field", ""), f.get("value", "")
    kind = _KIND.get(field, "text")
    if not op or kind == "text" or op in ("contains", "not"):
        if kind == "bool" and op is None and value in ("yes", "no"):
            return bool(it.get("favorite")) == (value == "yes")
        has = str(value).lower() in _text(it, field).lower()
        return not has if op == "not" else has
    if kind in ("number", "duration"):
        try:
            n = float(it.get(field) if field not in ("play_count", "listened", "skips", "recent_plays") else (it.get(field) or 0))
            want = float(value)
        except (TypeError, ValueError):
            return False
        return n <= want if op == "lte" else n >= want
    if kind == "date":
        at = _date_ms(it.get(field))
        if op == "never":
            return at is None
        try:
            cutoff = time.time() * 1000 - float(value) * _UNIT_DAYS.get(f.get("unit") or "d", 1) * 86_400_000
        except (TypeError, ValueError):
            return False
        return (at is not None and at >= cutoff) if op == "within" else (at is None or at < cutoff)
    return True


def tracks(s: dict, items: list, playlist: Optional[dict]) -> list:
    """The share's tracks now, in order. `items`: the library (with listening fields); `playlist`: its detail."""
    if s["kind"] == "track":
        return [it for it in items if (it.get("track_id") or it.get("youtube_id")) == s["ref"]]
    if s["kind"] == "favorites":
        return [it for it in items if it.get("favorite")]
    if not playlist:
        return []
    filters = playlist.get("filters") or []
    if filters:
        hits = [it for it in items if all(_match(it, f) for f in filters)]
        sort = playlist.get("sort") or {}
        if sort.get("field"):
            fld, rev = sort["field"], sort.get("dir") != "asc"
            if fld in _NUMERIC_SORT:
                hits.sort(key=lambda it: float(_text(it, fld) or 0), reverse=rev)
            else:
                hits.sort(key=lambda it: _text(it, fld).lower(), reverse=rev)
        return hits[: sort["limit"]] if sort.get("limit") else hits
    by_id = {(it.get("track_id") or it.get("youtube_id")): it for it in items}
    return [by_id[t] for t in playlist.get("track_ids") or [] if t in by_id]
