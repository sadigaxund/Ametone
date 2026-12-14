"""Where a Shared list came from (spec SHR-02, SHR-16, SHR-28).

A Shared list is a copy: its tracks, its name and its picture are taken from the source when the link is made, and the
source can change or go without touching it. A list with Keep Up to Date on (`follow`) takes them again whenever it is
read: a playlist, Favorites or a Browse group, as the account that made the link sees it. What it took last is stored
with the link, so a source that is deleted leaves a plain copy behind.
"""
from __future__ import annotations

import hashlib
import time
from contextlib import contextmanager
from typing import Optional

from . import accounts, shares, writeback
from .config import db, log

FOLLOWS = ("playlist", "favorites", "group")
TTL = 5.0  # guests' requests come in bursts: a list is looked up again after this many seconds
_rows_at: dict = {}   # owner -> (when, the library's rows as that account sees them)
_looked_at: dict = {}  # token -> when its source was last read


@contextmanager
def _as(owner: Optional[str]):
    """Read as the account that made the link: Favorites, plays and listening are each account's own."""
    t = accounts.set_current(owner or None)
    try:
        yield
    finally:
        accounts.reset(t)


def read_again(owner: Optional[str]) -> None:
    """The owner is looking: the next read takes the library as it is this moment."""
    _rows_at.pop(owner or "", None)


def _rows(owner: Optional[str]) -> list:
    now, key = time.monotonic(), owner or ""
    at, rows = _rows_at.get(key, (0.0, None))
    if rows is None or now - at > TTL:
        from .routes.library import library_rows
        with _as(owner):
            rows = library_rows()
        _rows_at[key] = (now, rows)
    return rows


def _track_id(it: dict) -> str:
    return it.get("track_id") or it.get("youtube_id")


# ---- Browse groups (the page's rule: features/library/browse/facets.ts valuesOf, itemsForFacet) ----

def _values(it: dict, field: str) -> list:
    if field == "artist":
        return it.get("artists") or []
    if field == "genre":
        return it.get("genres") or []
    if field == "album":
        return it.get("albums") or ([it["album"]] if it.get("album") else [])
    if field == "year":
        return [] if it.get("year") in (None, "") else [str(it["year"])]
    fields = it.get("custom_fields") or {}
    key = next((k for k in fields if k.lower() == field.lower()), None)
    if key is None:
        return []
    raw = fields[key]
    text = "|".join(str(x) for x in raw) if isinstance(raw, list) else str(raw or "")
    return text.replace(",", "|").replace(";", "|").split("|")


def group_tracks(items: list, ref: str) -> list:
    field, _, value = ref.partition("\0")
    return [it for it in items if value and any(str(v).strip() == value for v in _values(it, field))]


# ---- What the source holds now ----

def _playlist(s: dict) -> Optional[dict]:
    pl = db.get_playlist(s["ref"])
    first = accounts.primary_id() or ""
    return pl if pl and (pl.get("owner") or first) == (s.get("owner") or first) else None


def can_follow(s: dict) -> bool:
    """Is there a list to keep up with? Not for one track or picked tracks, nor once the playlist is deleted."""
    return s["kind"] in FOLLOWS and (s["kind"] != "playlist" or _playlist(s) is not None)


def source_tracks(s: dict) -> Optional[list]:
    """The source's track ids now, in its order; None when there is no source to read."""
    items = _rows(s.get("owner"))
    if s["kind"] == "group":
        return [_track_id(it) for it in group_tracks(items, s["ref"])]
    pl = _playlist(s) if s["kind"] == "playlist" else None
    if s["kind"] == "playlist" and pl is None:
        return None
    return [_track_id(it) for it in shares.tracks({"kind": s["kind"], "ref": s["ref"]}, items, pl)]


# ---- The picture: copied, never looked up at the source while someone opens the link ----

def _file(path: Optional[str]):
    if not path or not writeback.exists(path):
        return None

    def load() -> bytes:
        with open(writeback.path(path), "rb") as fh:
            return fh.read()
    return f"{path}@{writeback.mtime(path)}", load


def _track_cover(audio_id: int) -> Optional[bytes]:
    from fastapi import HTTPException
    from .routes.library import library_cover
    try:
        return library_cover(audio_id, None).body
    except HTTPException:
        return None


def _picture(s: dict):
    """The source's picture as (version, load), or None: the playlist's, the Browse group's own, or for one track its
    artist's Browse image, else its cover. Favorites has none (the page draws the heart)."""
    from .store import facet_cover_path
    if s["kind"] == "playlist":
        from .routes.share import _pl_cover
        return _file(_pl_cover(s["ref"]))
    if s["kind"] == "group" and "\0" in s["ref"]:
        return _file(facet_cover_path(*s["ref"].split("\0", 1)))
    if s["kind"] == "track":
        it = next((it for it in _rows(s.get("owner")) if _track_id(it) == s["ref"]), None)
        if it:
            artist = (it.get("artists") or [""])[0]
            return (_file(facet_cover_path("artist", artist)) if artist else None) or \
                (f"track@{it.get('updated_at')}", lambda: _track_cover(it["id"]))
    return None


def copy_picture(s: dict) -> None:
    """Give the link its own copy of the source's picture, when that is another one than last time."""
    found = _picture(s)
    version = found[0] if found else ""
    if s.get("copy_of") == version:
        return
    data = None
    if found:
        from .render import normalize_cover
        try:
            raw = found[1]()
            data = normalize_cover(raw, max_side=600)[0] if raw else None
        except Exception as e:
            log.warning("The picture of Shared list %s was not copied: %s", s["token"], e)
            return  # tried again the next time
    path = shares.copy_path(s["token"])
    v = hashlib.sha1(data).hexdigest()[:10] if data else ""
    if data and v != s.get("copy_v"):
        writeback.write_bytes(path, data)
    elif not data and writeback.exists(path):
        writeback.remove(path)
    shares.note_copy(s, version, v)


def ensure_picture(s: dict) -> None:
    """A link made before pictures were copied gets its copy once (its source may be gone: then it has none)."""
    if "copy_of" not in s:
        copy_picture(s)


# ---- Keep Up to Date ----

def refresh(s: dict, fresh: bool = False) -> None:
    """Bring a list that keeps up to date to what its source holds now."""
    if not s.get("follow"):
        return
    now = time.monotonic()
    if not fresh and now - _looked_at.get(s["token"], -TTL) < TTL:
        return
    _looked_at[s["token"]] = now
    ids = source_tracks(s)
    if ids is None:
        if not writeback.exists(_playlist_file(s["ref"])):  # deleted, not only missing from an index being rebuilt
            shares.follow(s, False)
        return
    pl = _playlist(s) if s["kind"] == "playlist" else None
    shares.take(s, ids, (pl or {}).get("name") or "")
    copy_picture(s)


def _playlist_file(pid: str) -> str:
    from .store import playlist_sidecar_path
    return playlist_sidecar_path(pid)


def start(s: dict) -> None:
    """Keep Up to Date switched on: from now on the list, its name and its picture are the source's."""
    if not can_follow(s):
        raise shares.ShareError("There is no list to keep up with.")
    shares.set_image(s["token"], None)
    shares.follow(s, True)
    read_again(s.get("owner"))
    refresh(s, fresh=True)


def stop(s: dict) -> None:
    """Switched off: the list stays as it is at this moment."""
    read_again(s.get("owner"))
    refresh(s, fresh=True)
    shares.follow(s, False)


def playlist_leaving(pid: str) -> None:
    """A playlist is about to be deleted: links that keep up with it stay as plain copies of what it holds now."""
    for s in shares.following("playlist", pid):
        stop(s)
