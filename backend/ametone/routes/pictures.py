"""Adjust (LIB-77): the whole picture a cover, playlist, group, Shared list or account picture was cut from (adjusted.py)."""
import base64

from fastapi import APIRouter, Body, HTTPException, Query

from .. import adjusted, sources

router = APIRouter()


@router.get("/pictures/full")
def picture_full(kind: str = Query(...), id: str = Query("")):
    """{full_base64, fit: {zoom, x, y}}, or both null when the picture in use was not adjusted."""
    try:
        return adjusted.get({"kind": kind, "id": id}) or {"full_base64": None, "fit": None}
    except LookupError:
        raise HTTPException(status_code=404, detail="Not found")


@router.get("/pictures/source")
def picture_source(url: str = Query(..., max_length=2000)):
    """{full_base64} of an opened link's cover, from its source plugin: a page cannot read another site's picture itself."""
    data = sources.cover(url)
    if not data:
        raise HTTPException(status_code=404, detail="Not found")
    return {"full_base64": base64.b64encode(data).decode()}


@router.put("/pictures/full")
def picture_full_keep(body: dict = Body(...)):
    """Keep the whole picture of one just saved: {kind, id, full_base64, fit}."""
    try:
        return {"kept": adjusted.keep(body, base64.b64decode(body.get("full_base64") or ""), body.get("fit") or {})}
    except LookupError:
        raise HTTPException(status_code=404, detail="Not found")
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(status_code=422, detail="Could not read that image.")
