"""Uploads in pieces (uploads.py): start one, send its pieces; /upload and /library/import then take it by id."""
from fastapi import APIRouter, Body, HTTPException, Query, Request
from .. import accounts, uploads

router = APIRouter()


@router.post("/uploads")
def upload_start(body: dict = Body(...)):
    """Start an upload in pieces: {name, size} -> {id, piece} (the piece size the page should send)."""
    try:
        return uploads.start(body.get("name"), int(body.get("size") or 0), accounts.me())
    except (TypeError, ValueError) as e:
        status = getattr(e, "status", 400)
        raise HTTPException(status_code=status, detail=str(e))


@router.put("/uploads/{uid}")
async def upload_piece(uid: str, request: Request, offset: int = Query(..., ge=0)):
    """One piece, as the raw request body, at `offset` (pieces come in order; a repeat of the last one is refused
    with 409 and the offset expected, so a page can resume)."""
    data = await request.body()
    try:
        return uploads.put(uid, offset, data, accounts.me())
    except uploads.UploadError as e:
        raise HTTPException(status_code=e.status, detail=str(e))
