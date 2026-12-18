"""Import of several links, worked through on the server one at a time: kept on disk and resumed after a restart, each
failed one tried again by itself a few times. Items belong to the account that sent them."""
import json
import os
import shutil
import threading
import time
import uuid

TRIES = 3
WAIT_S = (30, 120, 600)  # before the 2nd, 3rd try
KEEP_FILES_S = 7 * 86400  # a server without a library keeps finished files this long for the app
_lock = threading.Lock()
_wake = threading.Event()
_items: list = []
_progress: dict = {}  # item id -> 0-100 while it is worked on
_path = ""
_started = False


def init(cache_root: str) -> None:
    """Read the queue and start its worker; an item that was being worked on starts over."""
    global _path, _started
    _path = os.path.join(cache_root, "import-queue.json")
    try:
        with open(_path, encoding="utf-8") as fh:
            _items[:] = json.load(fh)
    except (OSError, ValueError):
        _items[:] = []
    from .routes.download import _ready, _ready_lock
    for it in _items:
        if it["state"] == "working":
            it["state"] = "waiting"
        if it["state"] == "ready" and os.path.isfile(it.get("file") or ""):
            with _ready_lock:
                _ready[os.path.realpath(it["file"])] = it["dir"]
    if not _started:
        _started = True
        threading.Thread(target=_work, daemon=True, name="import-queue").start()


def _save() -> None:
    tmp = _path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(_items, fh)
    os.replace(tmp, _path)


def _mine(owner: str) -> list:
    return [it for it in _items if it["owner"] == owner]


def _active(it: dict) -> bool:
    return it["state"] in ("waiting", "working", "retrying")


def add(owner: str, rows: list, later: bool) -> int:
    """Queue links ({url, title, author, duration, thumbnail}); one already waiting or in the library is not taken twice."""
    from . import sources
    from .config import BROWSER_DOWNLOAD_MODE
    from .store import has_whole
    n = 0
    with _lock:
        if not any(_active(it) for it in _mine(owner)):  # a new run: the last one's finished rows go
            _items[:] = [it for it in _items if it["owner"] != owner or it["state"] not in ("done", "already")]
            for it in _mine(owner):
                it["old"] = True  # failed in an earlier run: listed, not counted in this one
        for r in rows:
            url = str(r.get("url") or "").strip()
            try:
                vid = sources.item_id(url)
            except Exception:
                continue
            if any(it["video_id"] == vid and (_active(it) or it["state"] == "ready") for it in _mine(owner)):
                continue
            _items[:] = [it for it in _items if not (it["owner"] == owner and it["video_id"] == vid and it["state"] in ("failed", "notfound"))]
            dur = r.get("duration") if isinstance(r.get("duration"), (int, float)) else None
            state = "already" if not BROWSER_DOWNLOAD_MODE and has_whole(vid, dur) else "waiting"
            _items.append({"id": uuid.uuid4().hex[:12], "owner": owner, "url": url, "video_id": vid,
                           "title": str(r.get("title") or "")[:300], "author": str(r.get("author") or "")[:300],
                           "thumbnail": str(r.get("thumbnail") or "")[:1000],
                           "duration": dur, "later": bool(later), "state": state, "tries": 0, "next_at": 0,
                           "reason": "", "at": time.time()})
            n += state == "waiting"
        _save()
    _wake.set()
    return n


def status(owner: str) -> dict:
    with _lock:
        rows = [{k: it.get(k) for k in ("id", "url", "video_id", "title", "author", "thumbnail", "later", "state", "reason", "file", "filename", "old")}
                | ({"progress": _progress.get(it["id"], 0)} if it["state"] == "working" else {}) for it in _mine(owner)]
    return {"items": rows, "active": any(r["state"] in ("waiting", "working", "retrying") for r in rows)}


def retry(owner: str, ids: list) -> None:
    with _lock:
        for it in _mine(owner):
            if it["state"] in ("failed", "notfound") and (not ids or it["id"] in ids):
                it.update(state="waiting", tries=0, next_at=0, reason="", old=False)
        _save()
    _wake.set()


def stop(owner: str) -> None:
    """Drop what waits; the one being worked on finishes."""
    with _lock:
        _items[:] = [it for it in _items if it["owner"] != owner or it["state"] not in ("waiting", "retrying")]
        _save()


def dismiss(owner: str, ids: list) -> None:
    """Forget finished or failed rows; a file the app took stays listed as done until the next run."""
    with _lock:
        for it in [it for it in _mine(owner) if it["id"] in ids and not _active(it)]:
            if it.get("dir"):
                shutil.rmtree(it["dir"], ignore_errors=True)
            if it["state"] == "ready":
                it.update(state="done", file=None, dir=None)
            else:
                _items.remove(it)
        _save()


def _next():
    now = time.time()
    with _lock:
        for it in _items:
            if it["state"] in ("waiting", "retrying") and it["next_at"] <= now:
                it["state"] = "working"
                _save()
                return dict(it)
        for it in [it for it in _items if it["state"] == "ready" and now - it["at"] > KEEP_FILES_S]:
            shutil.rmtree(it.get("dir") or "", ignore_errors=True)
            _items.remove(it)
    return None


def _finish(item_id: str, **changes) -> None:
    _progress.pop(item_id, None)
    with _lock:
        for it in _items:
            if it["id"] == item_id:
                it.update(changes, at=time.time())
        _save()


def _work() -> None:
    from .config import log
    from .import_one import Failed, NotFound, import_one
    while True:
        it = _next()
        if not it:
            _wake.wait(30)
            _wake.clear()
            continue
        try:
            got = import_one(it, lambda p, i=it["id"]: _progress.__setitem__(i, round(p)))
            _finish(it["id"], **got)
        except NotFound as e:
            _finish(it["id"], state="notfound", reason=str(e))
        except Exception as e:
            tries = it["tries"] + 1
            log.warning("Import queue: %s failed (try %d): %s", it["url"], tries, e)
            from .jobs import friendly_download_error
            reason = str(e) if isinstance(e, Failed) else friendly_download_error(e, "save")
            if tries < TRIES:
                _finish(it["id"], state="retrying", tries=tries, next_at=time.time() + WAIT_S[tries - 1], reason=reason)
            else:
                _finish(it["id"], state="failed", tries=tries, reason=reason)
