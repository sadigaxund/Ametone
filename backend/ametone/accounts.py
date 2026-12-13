"""Accounts with their own data (docs/plan.md phase 7).

Music files are shared by every account (like Jellyfin). Each account has its own playlists, Favorites, plays and
listening stats, pins, Shared lists, and saved Looks and EQ profiles.

The account a request belongs to is set by the sign-in gate (`app.py`) in a context variable, so data code asks
`uid()` instead of passing the request around. Without sign-in there is one account and nothing changes.

Existing data belongs to the first admin (the *primary* account, `primary` in auth.json, never moved by a role): its Favorites and plays stay in the track sidecars,
its pins, presets and stats in their old files, and playlists or Shared lists without an `owner` are its. Every other
account keeps its Favorites, plays, pins and presets in one document, `.ametone/users/<id>.json` (or the cache root
without a library), and its stats in `.ametone/stats/stats-<id>.json`; playlists and Shared lists carry `owner`.
"""
from __future__ import annotations

import json
import os
import threading
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Optional

_current: ContextVar[Optional[str]] = ContextVar("ametone_account", default=None)
_dir: Optional[str] = None
_lock = threading.Lock()
_docs: dict = {}


def configure(library_dir: Optional[str], cache_root: str) -> None:
    global _dir
    _dir = os.path.join(library_dir, ".ametone", "users") if library_dir else os.path.join(cache_root, "users")
    _docs.clear()


def set_current(uid: Optional[str]):
    """Called by the sign-in gate for each request; returns the token to reset it with."""
    return _current.set(uid)


def reset(token) -> None:
    _current.reset(token)


def uid() -> Optional[str]:
    """The signed-in account of this request (None: sign-in is off, or nobody is signed in)."""
    return _current.get()


def primary_id() -> Optional[str]:
    """The first admin: the account that owns everything made before accounts had their own data. Written down once
    (auth.primary), so it stays that account's whatever its role becomes."""
    from . import auth
    return auth.primary() if auth.enabled() else None


def is_primary(who: Optional[str] = None) -> bool:
    """Does this request (or `who`) use the old, shared files? True without sign-in."""
    from . import auth
    if not auth.enabled():
        return True
    who = who if who is not None else uid()
    return who is None or who == primary_id()


def me() -> str:
    """The id to stamp on something new (a playlist, a Shared list); "" without sign-in."""
    return uid() or primary_id() or ""


def owns(owner: Optional[str]) -> bool:
    """May this request see a record with this `owner`? Records without one are the primary account's."""
    from . import auth
    if not auth.enabled():
        return True
    return (owner or primary_id() or "") == (uid() or primary_id() or "")


# ---- An account's own document (everyone but the primary) ----

def _path(who: str) -> Optional[str]:
    return os.path.join(_dir, f"{who}.json") if _dir and who else None


def _doc(who: str) -> dict:
    d = _docs.get(who)
    if d is None:
        from . import writeback
        d = writeback.read_json(_path(who)) or {}
        d.setdefault("favorites", [])
        d.setdefault("plays", {})
        _docs[who] = d
    return d


def _save(who: str) -> None:
    from . import writeback
    p = _path(who)
    if p:
        writeback.write_json(p, _docs[who], indent=1)


def get(key: str, default=None):
    """A value from this request's account document (only for a non-primary account)."""
    with _lock:
        return json.loads(json.dumps(_doc(uid() or "").get(key, default)))


def put(key: str, value) -> None:
    with _lock:
        _doc(uid() or "")[key] = value
        _save(uid() or "")


def favorites() -> set:
    with _lock:
        return set(_doc(uid() or "")["favorites"])


def set_favorite(track_id: str, on: bool, at: Optional[str] = None) -> None:
    """`at`: when it was pressed, for one made while the server was away."""
    from .merge import utc
    with _lock:
        d = _doc(uid() or "")
        favs = [t for t in d["favorites"] if t != track_id]
        if on:
            favs.append(track_id)
        d["favorites"] = favs
        d.setdefault("fav_at", {})[track_id] = (utc(at) or datetime.now(UTC)).isoformat()
        _save(uid() or "")


def favorite_at(track_id: str):
    """When this account last changed the track's Favorite (UTC ISO), or None."""
    with _lock:
        return _doc(uid() or "").get("fav_at", {}).get(track_id)


def bump_play(track_id: str, at: Optional[datetime] = None) -> dict:
    with _lock:
        d = _doc(uid() or "")
        p = d["plays"].setdefault(track_id, {"n": 0, "last": None})
        p["n"] += 1
        when = (at.astimezone().replace(tzinfo=None) if at else datetime.now()).isoformat(sep=" ", timespec="seconds")
        p["last"] = max(p["last"] or "", when)
        _save(uid() or "")
        return {"play_count": p["n"], "last_played": p["last"]}


def played() -> list:
    """This request's account's plays as library rows, to start its stats from (a non-primary account)."""
    with _lock:
        return [{"track_id": t, "play_count": p.get("n", 0), "last_played": p.get("last")} for t, p in _doc(uid() or "")["plays"].items()]


def overlay(items: list) -> list:
    """Give library items this account's Favorites and plays (in place). The primary account's are already there."""
    if is_primary():
        return items
    with _lock:
        d = _doc(uid() or "")
        favs, plays = set(d["favorites"]), d["plays"]
    for it in items:
        tid = it.get("track_id") or ""
        p = plays.get(tid) or {}
        it["favorite"] = 1 if tid in favs else 0
        it["play_count"] = p.get("n", 0)
        it["last_played"] = p.get("last")
    return items


def drop(who: str) -> None:
    """An account was removed: its document goes too (its playlists and Shared lists stay with their owner id)."""
    p = _path(who)
    with _lock:
        _docs.pop(who, None)
    if p:
        from . import writeback
        writeback.remove(p)
