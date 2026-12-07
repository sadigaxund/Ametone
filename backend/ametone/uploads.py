"""Uploads in pieces, and the limits on uploads (docs/plan.md 21-22; owner 2026-12-07).

A tunnel such as Cloudflare's takes at most 100 MB in one request, so a bigger file goes up in pieces: POST /uploads
starts one (name, size), PUT /uploads/{id}?offset= sends each piece (at most PIECE_MAX), and the ordinary endpoints
(/upload, /library/import) then take the staged file by its id (`staged`) instead of a file in the request. A staged
file belongs to the account that started it and is gone after a day unused.

Every upload is checked first: no larger than Largest Upload (setting `upload_max_gb`, 4 GB), and never so large that
the cache or library drive would fall under FREE_FLOOR free.
"""
import json
import os
import secrets
import shutil
import threading
import time
from typing import Optional

from . import settings
from .config import BROWSER_DOWNLOAD_MODE, CACHE_ROOT, DOWNLOAD_DIR

PIECE_MAX = 64 * 1024 * 1024      # one PUT; the page sends 32 MB pieces
FREE_FLOOR = 2 * 1024 ** 3        # never fill a drive past this
STALE_S = 86400
_lock = threading.Lock()


class UploadError(ValueError):
    def __init__(self, msg: str, status: int = 400):
        super().__init__(msg)
        self.status = status


def max_bytes() -> int:
    return int(settings.get_number("upload_max_gb") * 1024 ** 3)


def _gb(n: float) -> str:
    return f"{n / 1024 ** 3:.1f} GB"


def check_size(size: int) -> None:
    """Refuse an upload of `size` bytes that is too large, or that would leave too little free space."""
    if size > max_bytes():
        raise UploadError(f"That file is larger than this server's Largest Upload ({_gb(max_bytes())}; Settings › Server Storage).", 413)
    dirs = [CACHE_ROOT] + ([DOWNLOAD_DIR] if DOWNLOAD_DIR and not BROWSER_DOWNLOAD_MODE else [])
    for d in dirs:
        try:
            free = shutil.disk_usage(d).free
        except OSError:
            continue
        if free - size < FREE_FLOOR:
            raise UploadError(f"Not enough free space on the server for that file (it keeps {_gb(FREE_FLOOR)} free).", 507)


def _dir() -> str:
    d = os.path.join(CACHE_ROOT, "uploads")
    os.makedirs(d, exist_ok=True)
    return d


def _meta_path(uid: str) -> str:
    return os.path.join(_dir(), f"{uid}.json")


def _part(uid: str) -> str:
    return os.path.join(_dir(), f"{uid}.part")


def _valid_id(uid: str) -> bool:
    return len(uid) == 24 and all(c in "0123456789abcdef" for c in uid)


def _read(uid: str) -> Optional[dict]:
    if not _valid_id(uid):
        return None
    try:
        with open(_meta_path(uid), encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return None


def start(name: str, size: int, owner: str) -> dict:
    # The name as the page sent it, folders included ("Album/01 Song.flac": imports keep subfolders); no climbing out.
    parts = [x for x in str(name or "").replace("\\", "/").split("/") if x and x not in (".", "..")]
    name = "/".join(parts)[:512] or "upload"
    size = int(size)
    if size <= 0:
        raise UploadError("An empty file.")
    check_size(size)
    sweep()
    uid = secrets.token_hex(12)
    with open(_part(uid), "wb"):
        pass
    with open(_meta_path(uid), "w", encoding="utf-8") as fh:
        json.dump({"name": name, "size": size, "owner": owner or "", "at": time.time()}, fh)
    return {"id": uid, "piece": 32 * 1024 * 1024}


def put(uid: str, offset: int, data: bytes, owner: str) -> dict:
    m = _read(uid)
    if not m or m["owner"] != (owner or ""):
        raise UploadError("No such upload.", 404)
    with _lock:
        have = os.path.getsize(_part(uid))
        if offset != have:
            raise UploadError(f"Expected the piece at {have}.", 409)
        if have + len(data) > m["size"]:
            raise UploadError("More than the announced size.")
        with open(_part(uid), "ab") as fh:
            fh.write(data)
    return {"received": have + len(data), "size": m["size"]}


class Staged:
    """A finished upload in the shape of an UploadFile (filename, file), for the ordinary endpoints."""

    def __init__(self, uid: str, name: str):
        self.filename = name
        self.file = open(_part(uid), "rb")
        self._uid = uid

    async def read(self) -> bytes:
        return self.file.read()

    async def close(self) -> None:
        self.file.close()
        for p in (_part(self._uid), _meta_path(self._uid)):
            try:
                os.remove(p)
            except OSError:
                pass


def take(ids: list, owner: str) -> list:
    """The finished uploads with these ids, for this account. UploadError when one is missing or unfinished."""
    out = []
    for uid in ids:
        m = _read(str(uid))
        if not m or m["owner"] != (owner or ""):
            raise UploadError("No such upload.", 404)
        if os.path.getsize(_part(uid)) != m["size"]:
            raise UploadError(f"{m['name']} has not arrived whole yet.", 409)
        out.append(Staged(uid, m["name"]))
    return out


def sweep() -> None:
    """Uploads left unused for a day go."""
    now = time.time()
    for f in os.listdir(_dir()):
        p = os.path.join(_dir(), f)
        try:
            if now - os.path.getmtime(p) > STALE_S:
                os.remove(p)
        except OSError:
            pass
