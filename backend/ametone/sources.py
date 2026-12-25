"""Source plugins: packages registered under the entry point group `ametone.sources`. The class's members are in the
guide's Writing a Plugin page; the core fetches nothing from the internet itself."""
import os
import shutil
import re
import threading
from typing import Callable, Optional

API = 1
_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
_sources: dict = {}  # id -> instance, in load order
_problems: list = []  # [{package, version, message}] for Settings › Plugins
_lock = threading.Lock()


def valid_id(item_id) -> bool:
    """An item id as plugins must give them (it names cache files and archived originals)."""
    return isinstance(item_id, str) and bool(_ID.match(item_id))


class NoSource(ValueError):
    """No enabled source plugin handles this link (or none is installed)."""


def load() -> None:
    """(Re)scan the entry points. Safe to call again after a plugin was installed into a folder on sys.path."""
    from importlib.metadata import entry_points
    found, problems = {}, []
    for ep in entry_points(group="ametone.sources"):
        dist = getattr(ep, "dist", None)
        pkg, ver = (dist.name, dist.version) if dist else (ep.value.split(":")[0], "")
        try:
            obj = ep.load()
            src = obj() if isinstance(obj, type) else obj
        except Exception as e:  # a broken plugin must not take the server down
            problems.append({"package": pkg, "version": ver, "message": "Could not load this plugin.", "log": f"Could not load: {e}"})
            continue
        if getattr(src, "api", None) != API:
            problems.append({"package": pkg, "version": ver,
                             "message": "This plugin is made for another plugin API version."})
            continue
        sid = str(getattr(src, "id", ep.name))
        if sid in found:
            problems.append({"package": pkg, "version": ver,
                             "message": "Another plugin already uses this source id."})
            continue
        src._ametone_pkg, src._ametone_ver = pkg, ver
        found[sid] = src
    with _lock:
        _sources.clear()
        _sources.update(found)
        _problems[:] = problems


def all_sources() -> list:
    return list(_sources.values())


def problems() -> list:
    return list(_problems)


def active() -> list:
    """The sources in use, in the order Import lists them (IMP-72): the plugins that come with Ametone, then the others
    in the order they were added. (The load order is the plugin folder's, which says nothing.)"""
    from . import plugins
    st = plugins.state()
    off = set(st["disabled"])
    order = {}
    for name in (*plugins.DEFAULT_PLUGINS, *st["specs"], *plugins.env_specs()):
        order.setdefault(plugins._norm(name), len(order))
    on = [s for sid, s in _sources.items() if sid not in off]
    return sorted(on, key=lambda s: order.get(plugins._norm(getattr(s, "_ametone_pkg", "")), len(order)))


def describe() -> list:
    """For /config: what the Import box offers (`items`: a link to several can list its tracks)."""
    return [{"id": s.id, "name": getattr(s, "name", s.id), "hint": getattr(s, "hint", ""),
             "search": callable(getattr(s, "search", None)), "items": callable(getattr(s, "items", None)),
             "lists": callable(getattr(s, "is_list", None))}
            for s in active()]


def _get(source_id: Optional[str]):
    for s in active():
        if s.id == source_id:
            return s
    raise NoSource("This source is not installed or is turned off (Settings › Plugins).")


def resolve(url: str):
    """(source, item id) for a link. NoSource when nothing handles it; ValueError when its source finds it broken."""
    if not url or not isinstance(url, str):
        raise ValueError("Enter a link.")
    srcs = active()
    if not srcs:
        raise NoSource("Links and search need a source plugin on the server (Settings › Plugins).")
    url = url.strip()
    for s in srcs:
        iid = s.item_id(url)
        if iid is None:
            continue
        if not _ID.match(str(iid)):
            raise ValueError("A source gave an unusable id for this link.")
        return s, str(iid)
    raise NoSource("No installed source handles this link.")


def item_id(url: str) -> str:
    return resolve(url)[1]


def info(url: str) -> dict:
    s, iid = resolve(url)
    out = dict(s.info(url) or {})
    out.setdefault("title", iid)
    out["video_id"] = iid
    out["source"] = s.id
    return out


def search(query: str, limit: int = 30, source_id: Optional[str] = None) -> list:
    srcs = [_get(source_id)] if source_id else [s for s in active() if callable(getattr(s, "search", None))]
    if not srcs:
        raise NoSource("Search needs a source plugin on the server (Settings › Plugins).")
    s = srcs[0]
    if not callable(getattr(s, "search", None)):
        raise NoSource("This source has no search.")
    out = []
    for r in s.search(query, limit) or []:
        r = dict(r)
        r.setdefault("video_id", r.get("id"))
        r["source"] = s.id
        out.append(r)
    return out


class Tracks(list):
    """The tracks of a link; `total`: how many the link holds when these are only the first of them."""
    total: Optional[int] = None


def items(url: str, limit: int = 500) -> Optional[Tracks]:
    """The tracks of a link to several (an album, a playlist, a show) as search results, from the first plugin whose
    optional `items` answers; None when no plugin lists it (the link then opens as one track)."""
    if not url or not isinstance(url, str):
        raise ValueError("Enter a link.")
    url = url.strip()
    refused = None
    for s in active():
        fn = getattr(s, "items", None)
        if not callable(fn):
            continue
        # Two plugins can share a site (archive.org: Internet Archive and Live Music Archive): one refusing a link
        # (no open licence) leaves it to the next; the refusal is said only when no plugin lists it.
        try:
            got = fn(url)
        except ValueError as e:
            refused = refused or e
            continue
        if got is None:
            continue
        out = Tracks()
        out.total = getattr(got, "total", None) or (len(got) if len(got) > limit else None)
        for r in list(got)[:limit]:
            r = dict(r)
            r.setdefault("video_id", r.get("id"))
            if not _ID.match(str(r.get("video_id") or "")) or not r.get("url"):
                continue  # an unusable entry is left out, never shown
            r["source"] = s.id
            out.append(r)
        return out
    if refused:
        raise refused
    return None


def kind(url: str) -> str:
    """"list" or "one" when a plugin's optional `is_list` tells from the address alone (no request), else ""."""
    if not url or not isinstance(url, str):
        return ""
    for s in active():
        fn = getattr(s, "is_list", None)
        if not callable(fn):
            continue
        try:
            got = fn(url.strip())
        except Exception:
            continue
        if got is not None:
            return "list" if got else "one"
    return ""


def owner(url: str) -> str:
    """The id of the source a link belongs to, from its address, or "" when none knows it."""
    if not url or not isinstance(url, str):
        return ""
    for s in active():
        try:
            if s.item_id(url.strip()) is not None:
                return s.id
        except ValueError:  # its own link, but broken
            return s.id
        except Exception:
            pass
        try:
            fn = getattr(s, "is_list", None)
            if callable(fn) and fn(url.strip()) is not None:
                return s.id
        except Exception:
            pass
    return ""


def fetch_to_cache(url: str, cache_dir: str, progress_cb: Optional[Callable[[float], None]] = None) -> str:
    """The item's audio in cache_dir as <item id>.<ext>, downloaded once (one download per item at a time)."""
    from .render import find_cache_file, get_video_lock, is_partial_download
    s, iid = resolve(url)
    os.makedirs(cache_dir, exist_ok=True)
    with get_video_lock(iid):
        hit = find_cache_file(cache_dir, iid)
        if hit:
            if progress_cb:
                progress_cb(100.0)
            return hit
        # Already in the library's originals (an earlier save of this item, e.g. another part of a long video): a
        # local copy instead of downloading it again.
        from .config import ORIGINALS_DIR
        from .render import find_original
        kept = find_original(ORIGINALS_DIR, iid) if ORIGINALS_DIR and os.path.isdir(ORIGINALS_DIR) else None
        if kept:
            dest = os.path.join(cache_dir, os.path.basename(kept))
            tmp = dest + ".part"
            shutil.copyfile(kept, tmp)
            os.replace(tmp, dest)
            if progress_cb:
                progress_cb(100.0)
            return dest
        path = s.fetch(url, cache_dir, iid, progress_cb or (lambda p: None))
        if not path or not os.path.exists(path) or is_partial_download(path):
            path = find_cache_file(cache_dir, iid)
        if not path:
            raise RuntimeError("The source finished without a file.")
        if progress_cb:
            progress_cb(100.0)
        return path


def artist_image(source_id: Optional[str], ref) -> Optional[bytes]:
    if not ref:
        return None
    try:
        s = _get(source_id) if source_id else next((x for x in active() if callable(getattr(x, "artist_image", None))), None)
        fn = getattr(s, "artist_image", None)
        return fn(ref) if callable(fn) else None
    except Exception:
        return None


COVER_MAX = 20 * 1024 * 1024


def cover(url: str) -> Optional[bytes]:
    """The item's cover from its source plugin (`cover(url)`), or None: no such method, a failure, or not a picture
    of a sensible size. The core itself fetches nothing (the plugin does)."""
    try:
        s, _ = resolve(url)
        fn = getattr(s, "cover", None)
        data = fn(url) if callable(fn) else None
    except Exception:
        return None
    return bytes(data) if isinstance(data, (bytes, bytearray)) and 0 < len(data) <= COVER_MAX else None


def friendly_error(e) -> Optional[str]:
    for s in all_sources():
        fn = getattr(s, "friendly_error", None)
        if callable(fn):
            try:
                msg = fn(e)
            except Exception:
                msg = None
            if msg:
                return msg
    return None
