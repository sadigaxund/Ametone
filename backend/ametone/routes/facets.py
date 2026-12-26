"""Browse-by covers and suggestions (artist pictures)."""
import base64
import os
from fastapi import APIRouter, Body, HTTPException, Query, Response
from fastapi.responses import FileResponse
from typing import Optional
from .. import writeback, covers
from .. import sources
from ..render import normalize_cover
from ..config import FACETS_DIR, db, log
from ..store import FACET_FIELDS, keep_facet, kept_facets, _facet_dir, _facet_index_read, _facet_index_write, _facet_slug, _require_library, facet_cover_path, save_facet_cover

router = APIRouter()


@router.get("/facets")
def facets_list():
    """Which facet values have a custom cover: {field: [value, ...]}."""
    _require_library()
    fields = set(FACET_FIELDS)
    if FACETS_DIR and os.path.isdir(FACETS_DIR):
        fields.update(d for d in os.listdir(FACETS_DIR)
                      if os.path.isdir(os.path.join(FACETS_DIR, d)))
    return {f: sorted(_facet_index_read(f).values()) for f in sorted(fields)}


@router.get("/facets/kept")
def facets_kept():
    """Browse groups that stay without songs: made there, until someone removes them."""
    _require_library()
    return {"items": kept_facets()}


@router.put("/facets/kept")
def facet_keep(payload: dict = Body(...)):
    """{field, value, keep}: keep a group in Browse, or let it go (its own picture goes with it)."""
    _require_library()
    field, value = str(payload.get("field") or "").strip(), str(payload.get("value") or "").strip()
    if not field or not value or len(value) > 200:
        raise HTTPException(status_code=422, detail="field and value required")
    _facet_dir(field)  # refuses a name that cannot be a folder
    keep = bool(payload.get("keep", True))
    items = keep_facet(field, value, keep)
    if not keep:
        facet_cover_delete(field, value)
    return {"items": items}


@router.get("/facets/{field}/{value}/cover")
def facet_cover(field: str, value: str, s: Optional[int] = Query(None)):
    _require_library()
    lib_path = facet_cover_path(field, value)
    if not writeback.exists(lib_path):
        raise HTTPException(status_code=404, detail="No cover")
    path = writeback.path(lib_path)  # a picture waiting to be written is read from the cache
    size = covers.snap(s)
    if size:
        data = covers.sized("fc-" + os.path.basename(lib_path), str(writeback.mtime(lib_path)), size, lambda: open(path, "rb").read())
        if data:
            return Response(content=data, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})
    return FileResponse(path, media_type="image/jpeg",
                        headers={"Cache-Control": "private, max-age=86400"})


@router.put("/facets/{field}/{value}/cover")
def facet_cover_put(field: str, value: str, payload: dict = Body(...)):
    _require_library()
    b64 = payload.get("cover_base64")
    if not b64:
        raise HTTPException(status_code=422, detail="cover_base64 required")
    try:
        raw = base64.b64decode(b64)
    except Exception:
        raise HTTPException(status_code=422, detail="Invalid base64 image")
    data, _mime = normalize_cover(raw)
    if not data:
        raise HTTPException(status_code=422, detail="Could not decode image")
    save_facet_cover(field, value, data)
    return {"status": "ok"}


@router.delete("/facets/{field}/{value}/cover")
def facet_cover_delete(field: str, value: str):
    _require_library()
    slug = _facet_slug(value)
    path = os.path.join(_facet_dir(field), f"{slug}.jpg")
    try:
        writeback.remove(path)
    except OSError as e:
        log.warning("facet cover delete failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail="Could not remove the picture.")
    idx = _facet_index_read(field)
    if slug in idx:
        idx.pop(slug)
        _facet_index_write(field, idx)
    return {"status": "ok"}


def fetch_artist_pfp_task(url: str, artist: str):
    """After a save: when the track's first artist is the uploader on its source and has no picture yet, ask the plugin
    for the artist's picture. A failure keeps the track-cover fallback."""
    try:
        if writeback.exists(facet_cover_path("artist", artist)):
            return
        info = sources.info(url)
        if (info.get("author") or "").strip().lower() != artist.strip().lower():
            return  # saved artist isn't the channel — don't guess
        raw = sources.artist_image(info.get("source"), info.get("artist_ref"))
        data = normalize_cover(raw, max_side=600)[0] if raw else None
        if data:
            save_facet_cover("artist", artist, data)
            log.info("Saved channel avatar as default image for artist %r", artist)
    except Exception as e:
        log.warning("artist pfp fetch failed: %s", e)


@router.get("/suggestions")
def suggestions(kind: Optional[str] = Query(None), field: Optional[str] = Query(None),
                q: str = Query(""), limit: int = Query(10, ge=1, le=500)):
    """Suggestions from the library: kind=artist|genre, field=album|year|title|subtitle|composer|<key>, or field=__keys__
    for custom tag names. `limit` raises the default count (batch edit needs all)."""
    if kind in ("artist", "genre"):
        return {"suggestions": db.suggest_tags(kind, q, limit)}
    if field in ("artist", "genre"):
        return {"suggestions": db.suggest_tags(field, q, limit)}
    if field == "album":
        # Every album value, plus the single-album column.
        out, seen = [], set()
        for v in db.suggest_tags("album", q, limit) + db.suggest_values("album", q, limit):
            if v.lower() not in seen:
                seen.add(v.lower()); out.append(v)
        return {"suggestions": out[:limit]}
    if field == "__keys__":
        return {"suggestions": db.suggest_custom_keys(q, max(limit, 20))}
    if field:
        return {"suggestions": db.suggest_values(field, q, limit)}
    raise HTTPException(status_code=422, detail="provide kind=artist|genre or field=<name>")


@router.get("/pins")
def get_pins():
    """Browse groups pinned to the Library sidebar (pins.py)."""
    from .. import pins
    return {"items": pins.load()}


@router.put("/pins")
def put_pins(body: dict = Body(...)):
    from .. import pins
    try:
        return {"items": pins.save(body.get("items") or [])}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
