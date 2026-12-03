"""Share links (shares.py): the owner's /shares, and everything a guest loads, under /share/<token>/.

Guests never touch any other path: the page, its files, Background Sound, the share's track list, audio, covers,
hearts and listening reports all live under /share/<token>/, so one Cloudflare Access exception (/share/*) is the
whole exposure, and the token scopes every answer to that share's tracks. /share/ is open in the sign-in gate.
"""
import os
import re
import secrets
from typing import Optional
from fastapi import APIRouter, Body, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from .. import shares
from ..config import DIST_DIR, UI_DIR, db
from ..store import _abs, _require_library

router = APIRouter()
GUEST = "ametone_guest"
_ASSET = re.compile(r"^[A-Za-z0-9._-]+$")


# ---- The owner ----

@router.get("/shares")
def list_shares():
    """Every link, newest first; a playlist's link shows the playlist's current name."""
    _require_library()
    out = shares.list_all()
    for s in out:
        if s["kind"] == "playlist":
            pl = db.get_playlist(s["ref"])
            s["title"] = (pl or {}).get("name") or s["title"] or "Removed playlist"
    return {"shares": out}


@router.post("/shares")
def create_share(body: dict = Body(...)):
    _require_library()
    try:
        return shares.create(str(body.get("kind") or ""), str(body.get("ref") or ""), str(body.get("title") or ""),
                             str(body.get("duration") or ""), str(body.get("slug") or ""),
                             bool(body.get("allow_save")), body.get("show_hearts", True) is not False)
    except shares.ShareError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/shares/{token}")
def edit_share(token: str, body: dict = Body(...)):
    _require_library()
    try:
        return shares.update(token, extend=body.get("extend"), end=bool(body.get("end")),
                             allow_save=body.get("allow_save"), show_hearts=body.get("show_hearts"))
    except shares.ShareError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.delete("/shares/{token}")
def delete_share(token: str):
    _require_library()
    shares.delete(token)
    return {"ok": True}


# ---- Guests ----

_GONE = """<!doctype html><html lang="en" class="dark"><head><meta charset="utf-8"><meta name="viewport"
content="width=device-width,initial-scale=1"><title>Ametone</title><style>body{margin:0;min-height:100vh;display:grid;
place-items:center;background:#0f1115;color:#e7e9ee;font:16px system-ui,sans-serif}p{color:#9aa3b2}</style></head>
<body><div><h1>This link has ended.</h1><p>Ask whoever shared it for a new one.</p></div></body></html>"""


def _share(token: str, request: Request, audio: bool = False) -> dict:
    s = shares.get(token)
    if not s or not shares.allowed(s, request.cookies.get(GUEST, ""), audio):
        raise HTTPException(status_code=404, detail="This link has ended.")
    return s


def _items(s: dict) -> list:
    from .library import library_list
    items = library_list()["items"]
    pl = db.get_playlist(s["ref"]) if s["kind"] == "playlist" else None
    return shares.tracks(s, items, pl)


def _member(s: dict, audio_id: int) -> dict:
    it = next((it for it in _items(s) if it.get("id") == audio_id), None)
    if not it:
        raise HTTPException(status_code=404, detail="Not in this share.")
    return it


@router.get("/share/{token}")
def guest_root(token: str):
    return RedirectResponse(f"/share/{token}/")


@router.get("/share/{token}/")
def guest_page(token: str, request: Request):
    """The app's own page, its file paths moved under this share, in guest mode (it reads the path)."""
    s = shares.get(token)
    visitor = request.cookies.get(GUEST) or secrets.token_urlsafe(12)
    if not s or shares.state(s) != "live" or not shares.open_visit(s, visitor):
        return HTMLResponse(_GONE, status_code=404)
    with open(os.path.join(UI_DIR, "index.html"), encoding="utf-8") as fh:
        html = fh.read().replace('"/assets/', f'"/share/{token}/assets/')
    html = re.sub(r'\s*<link rel="manifest"[^>]*>', "", html)  # nothing to install from here
    r = HTMLResponse(html, headers={"Cache-Control": "no-store"})
    r.set_cookie(GUEST, visitor, max_age=365 * 86400, httponly=True, samesite="lax", path="/share/")
    return r


@router.get("/share/{token}/assets/{name}")
def guest_asset(token: str, name: str):
    if not _ASSET.match(name):
        raise HTTPException(status_code=404)
    path = os.path.join(DIST_DIR, "assets", name)
    if not os.path.isfile(path):
        raise HTTPException(status_code=404)
    if name.endswith(".css"):  # fonts and images named from the CSS
        with open(path, encoding="utf-8") as fh:
            css = fh.read().replace("url(/assets/", f"url(/share/{token}/assets/")
        return Response(css, media_type="text/css", headers={"Cache-Control": "public, max-age=86400"})
    return FileResponse(path, headers={"Cache-Control": "public, max-age=31536000, immutable"})


@router.get("/share/{token}/ambient/{name}")
def guest_ambient(token: str, name: str, request: Request):
    _share(token, request, audio=True)
    path = os.path.join(DIST_DIR, "ambient", name)
    if not _ASSET.match(name) or not os.path.isfile(path):
        raise HTTPException(status_code=404)
    return FileResponse(path, headers={"Cache-Control": "public, max-age=31536000"})


_FIELDS = ("id", "track_id", "youtube_id", "title", "subtitle", "filename", "artists", "album", "albums", "genres", "year",
           "duration", "updated_at", "created_at")


@router.get("/share/{token}/api/info")
def guest_info(token: str, request: Request):
    s = _share(token, request)
    items = [{k: it.get(k) for k in _FIELDS} for it in _items(s)]
    pl = db.get_playlist(s["ref"]) if s["kind"] == "playlist" else None
    hearts = s.get("stats", {}).get("hearts", {}) if s.get("show_hearts", True) else {}
    return {
        "token": token, "kind": s["kind"], "title": (pl or {}).get("name") or s.get("title") or "Shared",
        "description": (pl or {}).get("description") or "", "has_cover": bool(pl) and os.path.exists(_pl_cover(s["ref"])),
        "cover_version": str(os.path.getmtime(_pl_cover(s["ref"]))) if pl and os.path.exists(_pl_cover(s["ref"])) else "",
        "expires": s.get("expires"), "duration": s["duration"], "allow_save": s.get("allow_save", False),
        "show_hearts": s.get("show_hearts", True), "hearts": hearts, "items": items,
    }


def _pl_cover(pid: str) -> str:
    from ..store import playlist_cover_path
    return playlist_cover_path(pid)


@router.get("/share/{token}/api/audio/{audio_id}")
def guest_audio(token: str, audio_id: int, request: Request, q: Optional[str] = Query(None)):
    s = _share(token, request, audio=True)
    _member(s, audio_id)
    from .library import library_audio
    return library_audio(audio_id, request, q)


@router.get("/share/{token}/api/cover/{audio_id}")
def guest_cover(token: str, audio_id: int, request: Request, s: Optional[int] = Query(None)):
    sh = _share(token, request, audio=True)
    _member(sh, audio_id)
    from .library import library_cover
    return library_cover(audio_id, s)


@router.get("/share/{token}/api/playlist-cover")
def guest_playlist_cover(token: str, request: Request, s: Optional[int] = Query(None)):
    sh = _share(token, request)
    if sh["kind"] != "playlist":
        raise HTTPException(status_code=404)
    from .playlists import playlist_cover
    return playlist_cover(sh["ref"], s)


@router.get("/share/{token}/api/envelope/{audio_id}")
def guest_envelope(token: str, audio_id: int, request: Request):
    sh = _share(token, request, audio=True)
    _member(sh, audio_id)
    from .library import library_envelope
    return library_envelope(audio_id)


@router.post("/share/{token}/api/listen")
def guest_listen(token: str, request: Request, body: dict = Body(...)):
    s = _share(token, request, audio=True)
    tid = str(body.get("track_id") or body.get("trackId") or "")  # trackId: the player's own listen report
    shares.note(s, seconds=float(body.get("seconds") or 0), play=tid if body.get("played") else "")
    return {"ok": True}


@router.post("/share/{token}/api/heart")
def guest_heart(token: str, request: Request, body: dict = Body(...)):
    s = _share(token, request)
    if not s.get("show_hearts", True):
        raise HTTPException(status_code=404)
    st = shares.note(s, heart=str(body.get("track_id") or ""), heart_on=bool(body.get("on", True)))
    return {"hearts": st.get("hearts", {})}


@router.get("/share/{token}/api/file/{audio_id}")
def guest_file(token: str, audio_id: int, request: Request):
    s = _share(token, request)
    if not s.get("allow_save"):
        raise HTTPException(status_code=404)
    _require_library()
    it = _member(s, audio_id)
    detail = db.get_audio_detail(audio_id)
    path = _abs(detail["rel_path"])
    return FileResponse(path, filename=it.get("filename") or os.path.basename(path))
