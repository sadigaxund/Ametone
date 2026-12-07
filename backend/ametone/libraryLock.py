"""One server per library folder (spec SRV-28): two backends writing the same sidecars, playlists and journal would
lose each other's changes. The server holds an OS lock on `<library>/.ametone/server.lock` while it runs (released by
the OS when it stops, even on a crash); a second one on the same folder refuses to start and says which server holds
it. Where the folder's filesystem has no locks (some network mounts) this only warns.
"""
import datetime
import json
import os
import socket
from typing import Optional

_fh = None


class LibraryInUse(RuntimeError):
    pass


def acquire(library_dir: str, server_id: str) -> None:
    global _fh
    import fcntl
    path = os.path.join(library_dir, ".ametone", "server.lock")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    fh = open(path, "a+", encoding="utf-8")
    try:
        fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        fh.seek(0)
        who = _describe(fh.read())
        fh.close()
        raise LibraryInUse(f"Another Ametone server is using this library folder ({who}). Stop it first, or give this one another folder.")
    except OSError as e:
        from .config import log
        log.warning("Could not lock the library folder (%s); make sure only one Ametone server uses it.", e)
    fh.seek(0)
    fh.truncate()
    fh.write(json.dumps({"server_id": server_id, "host": socket.gethostname(), "pid": os.getpid(),
                         "since": datetime.datetime.now().isoformat(timespec="seconds")}))
    fh.flush()
    _fh = fh  # kept open: the lock lasts while this process runs


def _describe(text: str) -> str:
    try:
        d = json.loads(text or "{}")
    except ValueError:
        return "unknown"
    return f"on {d.get('host', '?')}, process {d.get('pid', '?')}, since {d.get('since', '?')}"


def held() -> Optional[bool]:
    return _fh is not None
