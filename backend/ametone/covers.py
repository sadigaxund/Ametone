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


# ---- Track covers, each picture once (docs/plan.md 17.7) ----
# A picture used by many tracks (an album's) is kept once: `h/<hash>.<ext>` (the embedded original, so the music disk
# is read once per picture version) and `h/<hash>_<size>.jpg`; `index.json` maps each track to its hash for the
# version it has. `/library` gives that hash, so the app asks for `/covers/<hash>` and browsers and offline copies
# share one copy too. Every file here is a cache: deleting the folder only costs one read per picture.
import json

_index: Optional[dict] = None


def _hdir() -> str:
    return os.path.join(_dir or "", "h")


def _load_index() -> dict:
    global _index
    if _index is None:
        try:
            with open(os.path.join(_dir or "", "index.json")) as fh:
                _index = json.load(fh)
        except (OSError, ValueError):
            _index = {}
    return _index


def _save_index() -> None:
    path = os.path.join(_dir or "", "index.json")
    os.makedirs(_dir or "", exist_ok=True)
    with open(path + ".tmp", "w") as fh:
        json.dump(_index, fh, separators=(",", ":"))
    os.replace(path + ".tmp", path)


def _ext(raw: bytes) -> str:
    return "png" if raw[:8] == b"\x89PNG\r\n\x1a\n" else "webp" if raw[8:12] == b"WEBP" else "jpg"


def _original_path(h: str) -> Optional[str]:
    for e in ("jpg", "png", "webp"):
        p = os.path.join(_hdir(), f"{h}.{e}")
        if os.path.exists(p):
            return p
    return None


def known_hash(track_id: str, version: str) -> Optional[str]:
    """The track's cover hash, when it was seen at this version (no disk read)."""
    if not _dir or not track_id:
        return None
    e = _load_index().get(track_id)
    return e[1] or None if e and e[0] == (version or "") else None


def hash_for(track_id: str, version: str, load: Callable[[], Optional[bytes]]) -> Optional[str]:
    """The track's cover hash, reading the original (`load`) only when this version was not seen yet. None: no cover."""
    if not _dir or not track_id:
        return None
    with _lock:
        idx = _load_index()
        e = idx.get(track_id)
        if e and e[0] == (version or ""):
            return e[1] or None
    raw = load()
    # SHA-256, 32 hex digits (128 bits) since 2026-12-09: a cut-down SHA-1 could be collided on purpose, putting one
    # picture in place of another. Older 20-digit names stay valid until their track's cover changes.
    h = hashlib.sha256(raw).hexdigest()[:32] if raw else ""
    with _lock:
        idx = _load_index()
        old = (idx.get(track_id) or [None, ""])[1]
        if h and not _original_path(h):
            os.makedirs(_hdir(), exist_ok=True)
            p = os.path.join(_hdir(), f"{h}.{_ext(raw)}")
            with open(p + ".tmp", "wb") as fh:
                fh.write(raw)
            os.replace(p + ".tmp", p)
        idx[track_id] = [version or "", h]
        _save_index()
        # The track's old picture goes when no other track uses it.
        if old and old != h and not any(v[1] == old for v in idx.values()):
            for name in os.listdir(_hdir()):
                if name.startswith(old):
                    try:
                        os.remove(os.path.join(_hdir(), name))
                    except OSError:
                        pass
    return h or None


def original(h: str) -> Optional[tuple]:
    """(bytes, mime) of the picture `h`, if kept."""
    p = _original_path(h) if _dir and h.isalnum() else None
    if not p:
        return None
    with open(p, "rb") as fh:
        data = fh.read()
    return data, {"png": "image/png", "webp": "image/webp"}.get(p.rsplit(".", 1)[1], "image/jpeg")


def _fit(img):
    """A picture as shown: letterbox bars a downloader padded around a video frame taken off (coverfit.py)."""
    from .coverfit import trim_bars
    return trim_bars(img)


def sized_hash(h: str, size: int) -> Optional[bytes]:
    """The picture `h` at `size` px, made once from the kept original, without letterbox bars (`f`: the trimmed
    generation; the page asks for it with `&f=1`, so browsers drop their older copies)."""
    if not _dir or not h.isalnum():
        return None
    path = os.path.join(_hdir(), f"{h}_{size}f.jpg")
    try:
        with open(path, "rb") as fh:
            return fh.read()
    except OSError:
        pass
    o = original(h)
    if not o:
        return None
    try:
        from PIL import Image
        img = _fit(Image.open(BytesIO(o[0])).convert("RGB"))
        img.thumbnail((size, size), Image.LANCZOS)
        buf = BytesIO()
        img.save(buf, format="JPEG", quality=82, optimize=True, progressive=True)
        data = buf.getvalue()
    except Exception:
        return None
    with open(path + ".tmp", "wb") as fh:
        fh.write(data)
    os.replace(path + ".tmp", path)
    try:
        os.remove(os.path.join(_hdir(), f"{h}_{size}.jpg"))  # the copy from before trimming
    except OSError:
        pass
    return data


def shown(h: str) -> Optional[tuple]:
    """(bytes, mime) of the picture `h` at full size as shown: trimmed when it had letterbox bars, else as kept."""
    o = original(h)
    if not o:
        return None
    try:
        from PIL import Image
        img = Image.open(BytesIO(o[0])).convert("RGB")
        fit = _fit(img)
        if fit.size == img.size:
            return o
        buf = BytesIO()
        fit.save(buf, format="JPEG", quality=88, optimize=True)
        return buf.getvalue(), "image/jpeg"
    except Exception:
        return o


def drop_per_track() -> None:
    """Sized copies kept per track before 2026-12-07 (`<track>__<version>_<size>.jpg`): the hashed ones replace them.
    Playlist and Browse covers (`pl-`, `fc-`) stay."""
    if not _dir or not os.path.isdir(_dir):
        return
    for name in os.listdir(_dir):
        if name.endswith(".jpg") and "__" in name and not name.startswith(("pl-", "fc-")):
            try:
                os.remove(os.path.join(_dir, name))
            except OSError:
                pass
