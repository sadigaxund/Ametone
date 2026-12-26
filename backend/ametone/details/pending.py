"""Several songs looked up: one list per account, kept on disk, so it goes on with the app closed and after a restart. A
song's details change only when the list is saved."""
import datetime
import json
import os
import threading
import time

from . import find

MODES = ("fill", "add", "replace")
SAVE_S = 2  # answers come every second: the file is written at most this often
_lock = threading.RLock()
_lists: dict = {}  # account -> {"mode", "items": [...], "rev"}
_path = ""
_dirty = threading.Event()


def init(cache_root: str) -> None:
    """Read the lists; songs not answered yet are asked again, and a save that was cut off goes on."""
    global _path
    find.init(cache_root)
    _path = os.path.join(cache_root, "details-pending.json")
    try:
        with open(_path, encoding="utf-8") as fh:
            _lists.update(json.load(fh))
    except (OSError, ValueError):
        pass
    find.sweep({r["v"] for li in _lists.values() for it in li["items"] for r in (it.get("found") or {}).get("answers", {}).get("Cover", [])})
    threading.Thread(target=_write_loop, daemon=True, name="details-save").start()
    for owner, li in _lists.items():
        for it in li["items"]:
            if it["state"] in ("waiting", "searching"):
                _ask(owner, it)
        for it in li["items"]:
            if it["state"] == "writing":
                it["state"] = "saving"
        if any(it["state"] == "saving" for it in li["items"]):
            _start_saving(owner)


def _write_loop() -> None:
    while True:
        _dirty.wait()
        _dirty.clear()
        _write()
        time.sleep(SAVE_S)


def _write() -> None:
    from ..own_tmp import own_tmp
    with _lock:
        text = json.dumps({o: li for o, li in _lists.items() if li["items"]})
    tmp = own_tmp(_path)
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write(text)
    os.replace(tmp, _path)


def _list(owner: str) -> dict:
    return _lists.setdefault(owner, {"mode": "fill", "items": [], "rev": 0})


def _touch(li: dict, it: dict | None = None) -> None:
    li["rev"] += 1
    if it is not None:
        it["rev"] = li["rev"]
    _dirty.set()


def _in(owner: str, it: dict) -> bool:
    return any(x is it for x in _list(owner)["items"])


def song_of(detail: dict) -> dict:
    """A library track as a question."""
    return {"title": (detail.get("title") or "").strip(), "subtitle": detail.get("subtitle") or "", "artists": detail.get("artists") or [],
            "length": round(detail.get("duration") or 0), "cover": _cover_of(detail)}


def _cover_of(detail: dict) -> bytes | None:
    from .. import covers
    from ..render import read_cover
    from ..store import _abs
    load = lambda: (read_cover(_abs(detail["rel_path"])) or (None,))[0]  # noqa: E731
    try:
        h = covers.hash_for(detail["track_id"], detail.get("updated_at") or "", load)
        return (covers.original(h) or (None,))[0] if h else None
    except OSError:
        return None


def cover_size(raw: bytes | None) -> list | None:
    if not raw:
        return None
    from io import BytesIO
    from PIL import Image
    try:
        return list(Image.open(BytesIO(raw)).size)
    except Exception:
        return None


def _ask(owner: str, it: dict) -> None:
    from ..config import db
    li = _list(owner)
    detail = db.get_audio_detail(it["id"])
    if not detail or detail.get("track_id") != it["track_id"]:
        with _lock:
            li["items"] = [x for x in li["items"] if x is not it]
            _touch(li)
        return
    song = song_of(detail)
    if not song["title"]:
        _answered(owner, it, {"state": "none", "why": "It has no title to search for", "answers": {}}, None)
        return
    mine = cover_size(song["cover"])

    def step(n: int):
        with _lock:
            if it["state"] == "waiting":
                it["state"] = "searching"
                _touch(li, it)

    find.look_up(song, lambda r: _answered(owner, it, r, mine), step, gone=lambda: not _in(owner, it))


def _answered(owner: str, it: dict, r: dict | None, mine) -> None:
    with _lock:
        if r is None or not _in(owner, it):
            return
        it.update(state=r["state"], why=r["why"], found=r, mine_cover=mine, on=r["state"] == "good")
        _touch(_list(owner), it)


def add(owner: str, ids: list) -> int:
    """Songs to look up; one already in the list stays as it is, with the choices made for it."""
    from ..config import db
    new = []
    with _lock:
        li = _list(owner)
        if not li["items"]:
            li["mode"] = "fill"
        have = {it["track_id"] for it in li["items"]}
        for i in ids:
            d = db.get_audio_detail(i)
            if not d or d.get("track_id") in have:
                continue
            have.add(d["track_id"])
            it = {"id": d["id"], "track_id": d["track_id"], "state": "waiting", "why": "", "on": False, "picks": {}}
            li["items"].append(it)
            _touch(li, it)
            new.append(it)
    threading.Thread(target=lambda: [_ask(owner, it) for it in new], daemon=True).start()
    return len(new)


def status(owner: str, since: int = 0) -> dict:
    """The list; `since` a rev: only the songs that changed after it."""
    with _lock:
        li = _list(owner)
        busy = sum(it["state"] in ("waiting", "searching") for it in li["items"])
        return {"rev": li["rev"], "mode": li["mode"], "ids": [it["id"] for it in li["items"]], "waiting": busy,
                "saving": sum(it["state"] in ("saving", "writing") for it in li["items"]), "items": [
                    {k: v for k, v in it.items() if k not in ("payload", "rev", "take")} for it in li["items"] if it.get("rev", 0) > since]}


def stop(owner: str) -> None:
    """Songs not asked yet leave the list, as they are."""
    with _lock:
        li = _list(owner)
        li["items"] = [it for it in li["items"] if it["state"] != "waiting"]
        _touch(li)


def discard(owner: str) -> None:
    with _lock:
        li = _list(owner)
        li["items"] = [it for it in li["items"] if it["state"] in ("saving", "writing")]
        _touch(li)


def choose(owner: str, body: dict) -> None:
    """What the user picked: `mode` for the list, `on` for `ids`, or one song's own `picks` and what a search from its
    window `found`."""
    with _lock:
        li = _list(owner)
        if body.get("mode") in MODES:
            li["mode"] = body["mode"]
            _touch(li)
        ids = set(body.get("ids") or [])
        for it in li["items"]:
            if it["id"] in ids and it["state"] in ("good", "check", "none"):
                if isinstance(body.get("found"), dict):
                    it.update(found=body["found"], state="check" if it["state"] == "none" else it["state"])
                if isinstance(body.get("picks"), dict):
                    it["picks"] = body["picks"]
                if "on" in body and it["state"] != "none":
                    it["on"] = bool(body["on"])
                _touch(li, it)


def save(owner: str, rows: list) -> int:
    """Take the songs in `rows` ({id, payload, cover}) over into the library, in the background; the rest of the list goes."""
    with _lock:
        li = _list(owner)
        want = {r.get("id"): r for r in rows if isinstance(r, dict)}
        for it in li["items"]:
            r = want.get(it["id"])
            if r and it["state"] in ("good", "check"):
                it.update(state="saving", payload={**(r.get("payload") or {}), "at": datetime.datetime.now(datetime.UTC).isoformat()}, take=r.get("cover"))
                _touch(li, it)
        li["items"] = [it for it in li["items"] if it["state"] in ("saving", "writing")]
        n = len(li["items"])
        _touch(li)
    _start_saving(owner)
    return n


def _start_saving(owner: str) -> None:
    threading.Thread(target=_save_all, args=(owner,), daemon=True, name="details-into-library").start()


def _save_all(owner: str) -> None:
    from .. import accounts
    from ..config import log
    accounts.set_current(owner or None)
    li = _list(owner)
    while True:
        with _lock:
            it = next((x for x in li["items"] if x["state"] == "saving"), None)
            if it:
                it["state"] = "writing"
        if not it:
            return
        try:
            into_library(it)
        except Exception as e:
            log.warning("Search Details: %s could not be saved: %s", it["track_id"], e)
            with _lock:
                it.update(state="check", why="Could not be saved", on=False)
                it.pop("payload", None)
                _touch(li, it)
            continue
        with _lock:
            li["items"] = [x for x in li["items"] if x is not it]
            _touch(li)


def into_library(it: dict) -> None:
    """One song's details through the same way as an edit; a detail changed meanwhile is settled by time (SRV-40)."""
    from .. import accounts, merge
    from ..config import db
    from ..store import apply_metadata_edit, read_sidecar
    detail = db.get_audio_detail(it["id"])
    if not detail or detail.get("track_id") != it["track_id"]:
        return
    payload = dict(it.get("payload") or {})
    cover = cover_payload(it.get("take"))
    payload, _, notes = merge.merge_edit(detail, payload, read_sidecar(it["track_id"]), accounts.me())
    if cover:
        payload["thumbnail_base64"] = cover
    if set(payload) - {"delimiter"}:
        apply_metadata_edit(detail, payload, notes=notes, how="Search Details")


def cover_payload(cid) -> str | None:
    import base64
    raw = find.cover_bytes(cid)
    return base64.b64encode(raw).decode() if raw else None
