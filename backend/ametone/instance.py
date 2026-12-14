"""This server's id: a random name made once and kept in the cache folder. The Android app keeps several addresses
of one server (home and public, docs/plan.md 17.6) and checks a new address against it before sending its sign-in
there, so an address that leads to some other server is never used."""
import os
import secrets
import threading

_lock = threading.Lock()
_id = None


def server_id() -> str:
    global _id
    if _id:
        return _id
    from .config import CACHE_ROOT
    path = os.path.join(CACHE_ROOT, "server_id")
    with _lock:
        try:
            with open(path) as fh:
                _id = fh.read().strip() or None
        except OSError:
            _id = None
        if not _id:
            _id = secrets.token_hex(12)
            try:
                os.makedirs(CACHE_ROOT, exist_ok=True)
                with open(path, "w") as fh:
                    fh.write(_id)
            except OSError:
                pass  # a read-only cache: this run keeps the id in memory
    return _id
