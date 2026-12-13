"""The system's change notices for the music folder (Linux inotify, through libc: no extra package). Each folder in it is
watched, hidden ones (Ametone's own `.ametone`) not. Where there are none (another system, a limit reached, a network
share changed from elsewhere) files are still looked at when played, at the start and by Look for New Files."""
import ctypes
import os
import struct
import sys
import threading
from typing import Callable

from .config import log

_CLOSE_WRITE, _MOVED_FROM, _MOVED_TO, _CREATE, _DELETE, _UNMOUNT, _OVERFLOW, _IGNORED, _ISDIR = (
    0x8, 0x40, 0x80, 0x100, 0x200, 0x2000, 0x4000, 0x8000, 0x40000000)
_MASK = _CLOSE_WRITE | _MOVED_FROM | _MOVED_TO | _CREATE | _DELETE | 0x01000000  # ONLYDIR


def start(root: str, changed: Callable[[list], None], lost: Callable[[], None]) -> bool:
    """Watch `root` from its own thread. `changed(paths)`: files or folders something happened to; `lost()`: the drive
    was taken away, or too much happened to tell."""
    if not sys.platform.startswith("linux"):
        return False
    libc = ctypes.CDLL(None, use_errno=True)
    fd = libc.inotify_init1(0o2000000)  # close on exec: a restarted server starts with its own
    if fd < 0:
        log.info("No change notices for the music folder: files are looked at when played and at the start.")
        return False
    at: dict = {}
    full = False

    def add(top: str) -> None:
        nonlocal full
        for d, dirs, _ in os.walk(top):
            dirs[:] = [x for x in dirs if not x.startswith(".")]
            w = libc.inotify_add_watch(fd, os.fsencode(d), _MASK)
            if w >= 0:
                at[w] = d
            elif not full:
                full = True
                log.warning("The system gives no more change notices (fs.inotify.max_user_watches): some folders of the "
                            "library are looked at only when played, at the start and by Look for New Files.")

    def run() -> None:
        add(root)
        while True:
            try:
                buf = os.read(fd, 65536)
            except OSError:
                return
            paths, off, whole = [], 0, False
            while off < len(buf):
                w, mask, _, n = struct.unpack_from("iIII", buf, off)
                name = os.fsdecode(buf[off + 16: off + 16 + n].rstrip(b"\0"))
                off += 16 + n
                if mask & (_UNMOUNT | _OVERFLOW):
                    whole = True
                elif mask & _IGNORED:
                    at.pop(w, None)
                    whole = whole or not at
                elif name and not name.startswith(".") and w in at:
                    p = os.path.join(at[w], name)
                    if mask & _ISDIR:
                        if mask & (_CREATE | _MOVED_TO):
                            add(p)
                        paths.append(p)
                    elif not mask & _CREATE:  # a new file is looked at once it is written
                        paths.append(p)
            if whole:
                lost()
            if paths:
                changed(paths)
    threading.Thread(target=run, daemon=True, name="folder-watch").start()
    return True
