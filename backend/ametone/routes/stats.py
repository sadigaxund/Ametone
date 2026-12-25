"""Listening stats: listen reports and the Stats tab data."""
import hashlib
import json
from fastapi import APIRouter, Body, Query, Request, Response
from fastapi.encoders import jsonable_encoder
from .. import accounts, stats, stats_report
from ..config import db
from .library import library_sizes
from ..store import _has_cover, _require_library

router = APIRouter()


@router.post("/stats/listen")
def stats_listen(payload: dict = Body(...)):
    """One listen ended: seconds heard, whether it counted as a play, finished or skipped, where it played from
    (device / server / compact) and the time to first sound. Only running totals are kept."""
    _require_library()
    src = str(payload.get("source") or "server")
    ttfs = payload.get("ttfs_ms")
    tid = str(payload.get("track_id") or "")[:200]
    stats.record_listen(tid, float(payload.get("seconds") or 0), bool(payload.get("played")),
                        bool(payload.get("finished")), bool(payload.get("skipped")),
                        src if src in ("device", "compact", "server") else "server", float(ttfs) if isinstance(ttfs, (int, float)) else None,
                        str(payload.get("id") or "")[:80] or None, str(payload.get("at") or "") or None,
                        per_track=db.has_track(tid))  # a made-up id counts in the totals only
    return {"ok": True}


@router.post("/stats/ambience")
def stats_ambience(payload: dict = Body(...)):
    """Background Sound heard: seconds and which mix (Stats › Ambience Listened)."""
    _require_library()
    stats.record_ambience(float(payload.get("seconds") or 0), str(payload.get("mix") or ""))
    return {"ok": True}


@router.post("/stats/study")
def stats_study(payload: dict = Body(...)):
    """The time studied on a device (`device`, its own totals in `days`: date -> {s, r, h}). Answers with what the
    account's other devices have, per day; no `days` only asks."""
    _require_library()
    return {"others": stats.record_study(str(payload.get("device") or ""), payload.get("days") or {})}


@router.get("/stats")
def stats_get(request: Request, range: str = Query("month")):
    """The Stats tab for a range, with today's stories. An ETag on the report, so an unchanged one is a 304."""
    _require_library()
    sizes = lambda: {int(k): v for k, v in library_sizes()["sizes"].items()}  # noqa: E731
    report = stats_report.build(range, accounts.overlay(db.get_library()), sizes, _has_cover)
    report["notice"] = stats.notice()
    body = json.dumps(jsonable_encoder(report), separators=(",", ":"), ensure_ascii=False).encode()
    tag = '"' + hashlib.blake2b(body, digest_size=12).hexdigest() + '"'
    headers = {"ETag": tag, "Cache-Control": "private, no-cache"}
    if tag in [t.strip() for t in request.headers.get("if-none-match", "").split(",")]:
        return Response(status_code=304, headers=headers)
    return Response(body, media_type="application/json", headers=headers)
