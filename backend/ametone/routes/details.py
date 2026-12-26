"""Search Details (details/): one song in its window, or several in a list that waits for Save or Discard."""
import threading
import time
import uuid

from fastapi import APIRouter, Body, HTTPException, Query

from .. import accounts, writeback
from ..details import find, pending
from ..details.sources import uuid_ok

router = APIRouter()
_jobs: dict = {}  # id -> {"at", "owner", "done", "result"}
_lock = threading.Lock()


def _me() -> str:
    return accounts.uid() or ""


def _match(m):
    """A picked match, sent back by the page as it got it."""
    if not isinstance(m, dict) or not uuid_ok(m.get("id")):
        return None
    return {"id": m["id"], "title": str(m.get("title") or ""), "note": str(m.get("note") or ""), "album": str(m.get("album") or ""),
            "artists": [str(a) for a in m.get("artists") or []], "year": str(m.get("year") or ""),
            "length": int(m.get("length") or 0), "score": int(m.get("score") or 0)}


@router.post("/details/search")
def details_search(body: dict = Body(...)):
    """Look one song up: {title, subtitle, artists, length, q (words typed), match (one of the found songs), track}."""
    from ..config import db
    text = lambda k: " ".join(str(body.get(k) or "").split())[:300]  # noqa: E731
    song = {"title": text("title"), "subtitle": text("subtitle"), "artists": [str(a)[:200] for a in body.get("artists") or []][:10],
            "length": round(float(body.get("length") or 0)), "q": text("q"), "match": _match(body.get("match"))}
    if not (song["title"] or song["q"] or song["match"]):
        raise HTTPException(status_code=422, detail="A title is needed.")
    mine = None
    if body.get("track") and db:
        detail = db.get_audio_detail(int(body["track"]))
        song["cover"] = pending._cover_of(detail) if detail else None
        mine = pending.cover_size(song["cover"])
    jid = uuid.uuid4().hex
    job = {"at": time.monotonic(), "owner": _me(), "done": 0, "result": None, "so_far": None, "mine_cover": mine}
    with _lock:
        for k in [k for k, j in _jobs.items() if time.monotonic() - j["at"] > 600]:
            del _jobs[k]
        _jobs[jid] = job
    find.look_up(song, lambda r: job.update(result=r), lambda n: job.update(done=n), now=True, gone=lambda: jid not in _jobs,
                 so_far=lambda r: job.update(so_far=r))
    return {"id": jid, "of": 3}


@router.get("/details/search/{jid}")
def details_search_status(jid: str):
    """How many sources have answered, the result once all have, and until then what is known (`so_far`)."""
    job = _jobs.get(jid)
    if not job or job["owner"] != _me():
        raise HTTPException(status_code=404, detail="This search is over. Search again.")
    return {"done": job["done"], "of": 3, "result": job["result"], "so_far": None if job["result"] else job["so_far"], "mine_cover": job["mine_cover"]}


@router.delete("/details/search/{jid}")
def details_search_stop(jid: str):
    """The window was closed: what was not asked yet is not asked."""
    if (_jobs.get(jid) or {}).get("owner") == _me():
        _jobs.pop(jid, None)
    return {"ok": True}


@router.get("/details/cover/{cid}")
def details_cover(cid: str):
    """A found picture in full, as an edit takes it ({thumbnail_base64})."""
    data = pending.cover_payload(cid)
    if not data:
        raise HTTPException(status_code=404, detail="This picture is no longer kept. Search again.")
    return {"thumbnail_base64": data}


@router.get("/details/pending")
def details_pending(since: int = Query(0)):
    """This account's list of several songs; `since`: only the songs changed after that rev."""
    return pending.status(_me(), since)


@router.post("/details/pending")
def details_add(body: dict = Body(...)):
    """Look up library tracks ({ids}); they join the list that waits."""
    added = pending.add(_me(), [i for i in body.get("ids") or [] if isinstance(i, int)][:5000])
    return {"added": added, **pending.status(_me())}


@router.post("/details/pending/{action}")
def details_do(action: str, body: dict = Body(default={})):
    """`stop`, `discard`, `choose` ({mode} or {ids, on, picks, found}) or `save` ({items: [{id, payload, cover}]})."""
    me = _me()
    if action == "stop":
        pending.stop(me)
    elif action == "discard":
        pending.discard(me)
    elif action == "choose":
        pending.choose(me, body)
    elif action == "save":
        pending.save(me, body.get("items") or [])
    else:
        raise HTTPException(status_code=404, detail="Not found")
    return pending.status(me, int(body.get("since") or 0))


def _names_file():
    from ..config import META_DIR
    import os
    return os.path.join(os.path.dirname(META_DIR), "detail_names.json") if META_DIR else None


@router.get("/details/names")
def details_names():
    """Which of the library's tags a found detail is saved as ({"Label": "Record Label"})."""
    return {"names": writeback.read_json(_names_file()) or {}}


@router.put("/details/names")
def details_set_name(body: dict = Body(...)):
    """Remember a tag's name for a found detail ({detail, name}); an empty name forgets it."""
    path, detail, name = _names_file(), str(body.get("detail") or "")[:100], str(body.get("name") or "").strip()[:100]
    if not path or not detail:
        raise HTTPException(status_code=422, detail="A detail is needed.")
    names = writeback.read_json(path) or {}
    if name and name != detail:
        names[detail] = name
    else:
        names.pop(detail, None)
    writeback.write_json(path, names)
    return {"names": names}
