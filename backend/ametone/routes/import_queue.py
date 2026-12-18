"""The import queue (import_queue.py): links sent once, worked through on the server."""
from fastapi import APIRouter, Body

from .. import accounts, import_queue

router = APIRouter()


def _me() -> str:
    return accounts.uid() or ""


@router.get("/import-queue")
def queue_status():
    """This account's queue: each item's state (waiting, working, retrying, done, already, failed, notfound, ready)."""
    return import_queue.status(_me())


@router.post("/import-queue")
def queue_add(body: dict = Body(...)):
    """Queue links ({items: [{url, title, author, duration, thumbnail}], later}); ones waiting or in the library are left."""
    rows = [r for r in body.get("items") or [] if isinstance(r, dict)][:1000]
    added = import_queue.add(_me(), rows, bool(body.get("later")))
    return {"added": added, **import_queue.status(_me())}


@router.post("/import-queue/retry")
def queue_retry(body: dict = Body(default={})):
    """Try failed items again (`ids`, or all of them)."""
    import_queue.retry(_me(), [str(i) for i in body.get("ids") or []])
    return import_queue.status(_me())


@router.post("/import-queue/stop")
def queue_stop():
    """Drop the waiting items; the one being worked on finishes."""
    import_queue.stop(_me())
    return import_queue.status(_me())


@router.post("/import-queue/dismiss")
def queue_dismiss(body: dict = Body(...)):
    """Forget finished, failed or taken items (`ids`)."""
    import_queue.dismiss(_me(), [str(i) for i in body.get("ids") or []])
    return import_queue.status(_me())
