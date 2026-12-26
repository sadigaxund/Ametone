"""The whole picture behind an adjusted one (LIB-77): a cover, playlist, group, Shared list or account picture is stored cut
to its square; here stays what it was cut from and where, so Adjust can be opened again. Only while that cut is in use."""
import base64
import hashlib
import os
import threading
from typing import Optional

from . import accounts, auth, covers, shares, writeback
from .config import META_DIR, db
from .render import normalize_cover, read_cover
from .store import _abs, facet_cover_path, playlist_cover_path, read_sidecar

MAX_SIDE = 1600
_lock = threading.Lock()


def _dir() -> Optional[str]:
    return os.path.join(os.path.dirname(META_DIR), "adjusted") if META_DIR else None


def _index() -> dict:
    d = _dir()
    return (writeback.read_json(os.path.join(d, "index.json"), lambda x: isinstance(x, dict)) or {}) if d else {}


def _file(key: str) -> str:
    return os.path.join(_dir(), hashlib.sha256(key.encode()).hexdigest()[:32] + ".jpg")


def _hash_of(path: Optional[str]) -> str:
    if not path or not writeback.exists(path):
        return ""
    with open(writeback.path(path), "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()[:32]


def _now(key: str) -> str:
    """The hash of the picture in use for `key`, or ""."""
    kind, _, ident = key.partition(":")
    if kind == "track":
        row = db.id_for(0, ident)
        d = db.get_audio_detail(row) if row else None
        if not d:
            return covers.newest_hash(ident) or ""  # in the Trash, or gone
        at = d.get("updated_at") or ""
        return covers.known_hash(ident, at) or covers.hash_for(ident, at, lambda: (read_cover(_abs(d["rel_path"])) or (None,))[0]) or ""
    if kind == "group":
        return _hash_of(facet_cover_path(*ident.split("\n", 1)))
    return _hash_of({"playlist": playlist_cover_path, "share": shares.image_path, "me": auth.picture_path}[kind](ident))


def _find(of: dict) -> str:
    """The key of what a page names: {kind, id}. LookupError: not there, or not this account's to change."""
    kind, ident = str(of.get("kind") or ""), str(of.get("id") or "")
    edits = not auth.enabled() or auth.role_of(auth.user_by_id(accounts.uid())) != "listener"
    if kind == "track" and edits and ident:
        row = int(ident) if ident.isdigit() else db.id_for(0, ident)
        d = db.get_audio_detail(row) if row else None
        if d:
            return "track:" + (d.get("track_id") or d["youtube_id"])
    if kind == "group" and edits and all(ident.partition("\n")):
        return "group:" + ident
    if kind == "playlist":
        pl = db.get_playlist(ident)
        if pl and accounts.owns(pl.get("owner")):
            return "playlist:" + ident
    if kind == "share" and shares.get_mine(ident):
        return "share:" + ident
    if kind == "me" and accounts.uid():
        return "me:" + accounts.uid()
    raise LookupError(kind)


def get(of: dict) -> Optional[dict]:
    """{full_base64, fit} when the picture in use was adjusted here, else None."""
    if not _dir():
        return None
    key = _find(of)
    now, rec = _now(key), _index().get(key)
    if not rec or not now or rec.get("cut") != now or not writeback.exists(_file(key)):
        return None
    with open(writeback.path(_file(key)), "rb") as fh:
        return {"full_base64": base64.b64encode(fh.read()).decode(), "fit": rec["fit"]}


def keep(of: dict, full: bytes, fit: dict) -> bool:
    """Called right after the cut picture was saved: what it was cut from. False without a place for it."""
    if not _dir():
        return False
    key = _find(of)
    now = _now(key)
    data, _ = normalize_cover(full, max_side=MAX_SIDE)
    if not now or not data or data[:2] != b"\xff\xd8":
        return False
    num = lambda k, lo, hi, d: min(hi, max(lo, float(fit.get(k, d))))  # noqa: E731
    with _lock:
        idx = _index()
        idx[key] = {"cut": now, "fit": {"zoom": num("zoom", 1, 10, 1), "x": num("x", 0, 100, 50), "y": num("y", 0, 100, 50)}}
        os.makedirs(_dir(), exist_ok=True)
        writeback.write_bytes(_file(key), data)
        writeback.write_json(os.path.join(_dir(), "index.json"), idx)
    return True


def drop(key: str) -> None:
    """Forget one at once (an account's photo removed or replaced)."""
    if not _dir():
        return
    with _lock:
        idx = _index()
        if idx.pop(key, None):
            writeback.remove(_file(key))
            writeback.write_json(os.path.join(_dir(), "index.json"), idx)


def sweep() -> None:
    """Daily: forget those whose picture was changed, removed or deleted since."""
    for key, rec in list(_index().items()):
        now = _now(key)
        if key.startswith("track:") and (not now or now == rec.get("cut")):
            if read_sidecar(key[6:]) is None:  # deleted for good; one in the Trash keeps it, and so does one not readable now
                drop(key)
        elif now != rec.get("cut"):
            drop(key)
