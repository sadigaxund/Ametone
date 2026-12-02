"""Sized cover copies for the app's screens (docs/next-round-design.md, "Covers and caching").

A list row shows a cover at about 40 px, a Browse card at about 140 px, yet the original is up to 1000 px. The app
asks for `?s=<size>` and gets a small JPEG made once and kept on the cache SSD as
`<cache>/covers/<key>__<hash of version>_<size>.jpg`. Track covers then never touch the music disk after the first
time. The file's own embedded cover is never changed.
"""
import hashlib
import os
import threading
from io import BytesIO
from typing import Callable, Optional

SIZES = (96, 160, 300, 600)
_dir: Optional[str] = None
_lock = threading.Lock()


def init(cache_root: str) -> None:
    global _dir
    _dir = os.path.join(cache_root, "covers")


def snap(size: Optional[int]) -> Optional[int]:
    """The smallest offered size at least as big as asked (the largest when bigger); None = the original."""
    if not size or size <= 0:
        return None
    return next((s for s in SIZES if s >= size), SIZES[-1])


def _safe(key: str) -> str:
    return "".join(c if c.isalnum() or c in "-_" else "_" for c in key)[:80] or "x"


def sized(key: str, version: str, size: int, load: Callable[[], Optional[bytes]]) -> Optional[bytes]:
    """The cover `key` at `size` px on its longest side. `load` gives the original bytes, called only on a miss.
    None when there is no cover or Pillow cannot read it."""
    if not _dir:
        return None
    stem = _safe(key) + "__"
    path = os.path.join(_dir, f"{stem}{hashlib.sha1((version or '').encode()).hexdigest()[:10]}_{size}.jpg")
    try:
        with open(path, "rb") as fh:
            return fh.read()
    except OSError:
        pass
    raw = load()
    if not raw:
        return None
    try:
        from PIL import Image
        img = Image.open(BytesIO(raw))
        img = img.convert("RGB")
        img.thumbnail((size, size), Image.LANCZOS)
        buf = BytesIO()
        img.save(buf, format="JPEG", quality=82, optimize=True, progressive=True)
        data = buf.getvalue()
    except Exception:
        return None
    with _lock:
        os.makedirs(_dir, exist_ok=True)
        tmp = path + ".tmp"
        with open(tmp, "wb") as fh:
            fh.write(data)
        os.replace(tmp, path)
        # Copies of an older version of this cover are stale now.
        for name in os.listdir(_dir):
            if name.startswith(stem) and os.path.join(_dir, name) != path and not name.endswith(f"_{size}.jpg.tmp"):
                if name.split("__", 1)[1].split("_", 1)[0] != os.path.basename(path).split("__", 1)[1].split("_", 1)[0]:
                    try:
                        os.remove(os.path.join(_dir, name))
                    except OSError:
                        pass
    return data
