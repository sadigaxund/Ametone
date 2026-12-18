"""Share links: the owner's /shares, and everything a guest loads, all under /share/<token>/ (open in the sign-in gate),
so the token limits every answer to that list's tracks."""
import base64
import os
import re
import secrets
import time
from typing import Optional
from urllib.parse import quote
from fastapi import APIRouter, Body, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from .. import covers, share_source, writeback, shares
from ..config import DIST_DIR, UI_DIR, db
from ..store import _abs, _require_library, not_set_aside
from ..throttle import client_address

router = APIRouter()
GUEST = "ametone_guest"
_VISITOR = re.compile(r"[A-Za-z0-9_-]{8,64}")


def _visitor(request: Request) -> str:
    """Who this guest is: the page's cookie, or for the apps (another address, so no cookie) the device's own id in
    the X-Ametone-Guest header, or ?g= on media requests (an audio element sends no header). Anything else is nobody."""
    v = request.cookies.get(GUEST) or request.headers.get("x-ametone-guest") or request.query_params.get("g") or ""
    return v if _VISITOR.fullmatch(v) else ""
_ASSET = re.compile(r"^[A-Za-z0-9._-]+$")


# ---- The owner ----

def _library() -> list:
    from .library import library_rows
    return library_rows()


def _seed(kind: str, ref: str, items: list) -> list:
    """The tracks a new Shared list starts with: its source as it is now."""
    pl = db.get_playlist(ref) if kind == "playlist" else None
    return [it.get("track_id") or it.get("youtube_id") for it in shares.tracks({"kind": kind, "ref": ref}, items, pl)]


def _given(ids, items: list) -> list:
    """Tracks the page names (a Browse group as it shows it, or picked one by one), kept to this library's and without
    those in Unresolved."""
    have = {it.get("track_id") or it.get("youtube_id") for it in items if not it.get("unresolved")}
    return list(dict.fromkeys(str(t) for t in (ids if isinstance(ids, list) else []) if str(t) in have))


def _out(token: str) -> dict:
    """A link as its owner's pages get it."""
    s = shares.get_mine(token)
    return {**shares._public(s), "can_follow": share_source.can_follow(s)}


@router.get("/shares")
def list_shares():
    """Every Shared list, newest first, those that keep up to date as their source is now. Links made before Shared
    lists had their own tracks (or their own copy of the picture) get them once here."""
    _require_library()
    out = shares.list_all()
    old = [s for s in out if not s["track_ids"] and (shares.get_mine(s["token"]) or {}).get("track_ids") is None]
    if old:
        items = _library()
        for s in old:
            pl = db.get_playlist(s["ref"]) if s["kind"] == "playlist" else None
            shares.fill(shares.get_mine(s["token"]), _seed(s["kind"], s["ref"], items), (pl or {}).get("name") or "")
    share_source.read_again(shares._owner())  # once for all of them
    for x in out:
        s = shares.get_mine(x["token"])
        if s is None:
            continue
        share_source.ensure_picture(s)
        share_source.refresh(s, fresh=True)
    return {"shares": [_out(x["token"]) for x in out if shares.get_mine(x["token"])]}


_PL_ID = re.compile(r"^[0-9a-f]{12}$")
_TRACK_ID = re.compile(r"^[A-Za-z0-9_-]{1,80}$")


@router.post("/shares")
def create_share(body: dict = Body(...)):
    _require_library()
    kind, ref = str(body.get("kind") or ""), str(body.get("ref") or "")
    # The thing shared must be the requester's own: a playlist of this account (its id also names its cover file),
    # a track by its id.
    if kind == "playlist":
        from .playlists import _mine
        if not _PL_ID.match(ref) or not _mine(ref):
            raise HTTPException(status_code=404, detail="Playlist not found")
    elif kind == "track" and not _TRACK_ID.match(ref):
        raise HTTPException(status_code=400, detail="Not a track.")
    items = _library()
    if kind == "group" and not body.get("track_ids"):
        ids = [it.get("track_id") or it.get("youtube_id") for it in share_source.group_tracks(items, ref)]
    else:
        ids = _given(body.get("track_ids"), items) if kind in ("group", "tracks") else _seed(kind, ref, items)
    if kind in ("track", "tracks") and not ids:
        for tid in [ref] if kind == "track" else body.get("track_ids") or []:
            not_set_aside(str(tid))
    try:
        made = shares.create(kind, ref, str(body.get("title") or ""), str(body.get("duration") or ""),
                             str(body.get("slug") or ""), bool(body.get("allow_save")),
                             body.get("show_hearts", True) is not False, ids)
        s = shares.get_mine(made["token"])
        share_source.copy_picture(s)
        if body.get("follow"):
            share_source.start(s)
        return _out(made["token"])
    except shares.ShareError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/shares/{token}")
def edit_share(token: str, body: dict = Body(...)):
    """Extend, End Now, options, a new name, tracks added or removed (`add` / `remove`), a new order (`track_ids`), a
    new address (`slug`: the old one stops working; the answer carries the new token), Keep Up to Date (`follow`)."""
    _require_library()
    follow = body.get("follow")
    for tid in body.get("add") or []:
        not_set_aside(str(tid))
    try:
        s = shares.get_mine(token)
        if follow is False and s and s.get("follow"):
            share_source.stop(s)
        done = shares.update(token, extend=body.get("extend"), end=bool(body.get("end")),
                             allow_save=body.get("allow_save"), show_hearts=body.get("show_hearts"),
                             title=body.get("title"), add=body.get("add"), remove=body.get("remove"),
                             order=body.get("track_ids"), bg=body.get("bg"), slug=body.get("slug"))
        s = shares.get_mine(done["token"])
        if follow is True and not s.get("follow"):
            share_source.start(s)
        return _out(done["token"])
    except shares.ShareError as e:
        raise HTTPException(status_code=404 if "No such" in str(e) else 400, detail=str(e))


@router.delete("/shares/{token}")
def delete_share(token: str):
    _require_library()
    shares.delete(token)
    return {"ok": True}


@router.get("/shares/summary")
def shares_summary():
    """Stats › Shared: this account's links together (totals that keep deleted links' numbers, the top lists and
    tracks, guests' listening per day)."""
    _require_library()
    return shares.summary()


@router.get("/shares/{token}/background")
def owner_share_background(token: str):
    """The link's background picture, for the owner's preview in Edit."""
    _require_library()
    path = shares.bg_image_path(token) if shares.get_mine(token) else None
    if not path or not writeback.exists(path):
        raise HTTPException(status_code=404, detail="No picture.")
    return FileResponse(writeback.path(path), media_type="image/jpeg", headers={"Cache-Control": "no-cache"})


@router.put("/shares/{token}/background")
def put_share_background(token: str, body: dict = Body(...)):
    """The link's own background picture (`image_base64`, up to 3840 px kept); `null` removes it."""
    _require_library()
    raw = body.get("image_base64")
    try:
        return shares.set_bg_image(token, None if raw is None else base64.b64decode(raw))
    except shares.ShareError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception:
        raise HTTPException(status_code=422, detail="Could not read that image.")


@router.put("/shares/{token}/image")
def put_share_image(token: str, body: dict = Body(...)):
    """A custom image for one Shared list (`cover_base64`); `null` goes back to the copy of its source's."""
    _require_library()
    s = shares.get_mine(token)
    if not s:
        raise HTTPException(status_code=404, detail="No such link.")
    if s.get("follow"):
        raise HTTPException(status_code=400, detail="This list keeps up to date by itself. Turn Keep Up to Date off to give it its own picture.")
    if body.get("cover_base64") is None:
        shares.set_image(token, None)
        return {"ok": True}
    from ..render import normalize_cover
    try:
        data, _ = normalize_cover(base64.b64decode(body["cover_base64"]), max_side=600)
    except Exception:
        data = None
    if not data:
        raise HTTPException(status_code=422, detail="Could not read that image.")
    shares.set_image(token, data)
    return {"ok": True}


def _image(s: dict, size: Optional[int]):
    """A Shared list's image: its own, else the copy of its source's. Favorites has none here (the page draws the
    heart tile). `size`: a small copy at about that size."""
    share_source.ensure_picture(s)
    for path in (shares.image_path(s["token"]), shares.copy_path(s["token"])):
        if path and writeback.exists(path):
            file, small = writeback.path(path), covers.snap(size)
            data = covers.sized("sh-" + os.path.basename(path), str(writeback.mtime(path)), small, lambda: open(file, "rb").read()) if small else None
            if data:
                return Response(content=data, media_type="image/jpeg", headers={"Cache-Control": "no-cache"})
            return FileResponse(file, media_type="image/jpeg", headers={"Cache-Control": "no-cache"})
    raise HTTPException(status_code=404, detail="No image")


@router.get("/shares/{token}/image")
def share_image(token: str, s: Optional[int] = Query(None)):
    _require_library()
    sh = shares.get_mine(token)
    if not sh:
        raise HTTPException(status_code=404)
    return _image(sh, s)


# ---- Guests ----

_GONE = """<!doctype html><html lang="en" class="dark"><head><meta charset="utf-8"><meta name="viewport"
content="width=device-width,initial-scale=1"><title>Ametone</title><style>%s
body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;color:#f5f5f5;
background:radial-gradient(120%% 80%% at 70%% 0%%,#10304a,#0f1116 55%%) fixed #0f1116;font:16px/1.5 Inter,system-ui,sans-serif}
main{padding:24px}svg{width:56px;height:56px}h1{margin:12px 0 4px;font:700 30px/1.2 Outfit,Inter,system-ui,sans-serif}
p{margin:0;color:#9ca9bf}</style></head><body><main><svg viewBox="6 6.5 52 52" aria-hidden="true"><defs>
<linearGradient id="g" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1"
stop-color="#6366f1"/></linearGradient></defs><path fill="url(#g)" d="M32 7C23.5 20 13.5 29.5 13.5 39.5a18.5 18.5 0 0 0 37
0C50.5 29.5 40.5 20 32 7Z"/><g fill="#fff"><rect x="21.25" y="33" width="5.5" height="14" rx="2.75"/><rect x="29.25" y="28"
width="5.5" height="24" rx="2.75"/><rect x="37.25" y="33" width="5.5" height="14" rx="2.75"/></g></svg>
<h1>This link has ended.</h1><p>Ask whoever shared it for a new one.</p></main></body></html>"""


def _gone_page(token: str) -> str:
    """The ended link's page, with the app's own two fonts from this share's files when the page is built."""
    css = ""
    folder = os.path.join(DIST_DIR, "assets")
    names = os.listdir(folder) if os.path.isdir(folder) else []
    for family, start in (("Inter", "inter-latin-"), ("Outfit", "outfit-latin-")):
        name = next((n for n in names if n.startswith(start) and not n.startswith(start + "ext-") and n.endswith(".woff2")), None)
        if name:
            css += ("@font-face{font-family:%s;font-weight:100 900;font-display:swap;src:url(/share/%s/assets/%s) format('woff2')}"
                    % (family, quote(token, safe=""), name))
    return _GONE % css


# Guessing addresses: unknown tokens are counted per visitor address; past 30 in 10 minutes it waits (a real guest
# never meets an unknown token more than now and then, an ended link is not unknown).
_MISSES: dict = {}
MISS_LIMIT, MISS_WINDOW = 30, 600


def _lookup(token: str, request: Request) -> Optional[dict]:
    who = client_address(request)
    now = time.time()
    seen = [t for t in _MISSES.get(who, []) if now - t < MISS_WINDOW]
    if len(seen) >= MISS_LIMIT:
        raise HTTPException(status_code=429, detail="Too many unknown links. Try again later.",
                            headers={"Retry-After": str(int(MISS_WINDOW - (now - seen[0])) + 1)})
    s = shares.get(token)
    if s is None:
        _MISSES[who] = seen + [now]
        if len(_MISSES) > 5000:
            for k in [k for k, v in _MISSES.items() if not v or now - v[-1] > MISS_WINDOW]:
                _MISSES.pop(k, None)
    return s


def _share(token: str, request: Request, audio: bool = False) -> dict:
    s = _lookup(token, request)
    if not s or not shares.allowed(s, _visitor(request), audio):
        raise HTTPException(status_code=404, detail="This link has ended.")
    return s


_LIST: list = [0.0, None]  # [when, the library's items]: guests' requests come in bursts (a page load asks ~10 times)


def _library_items() -> list:
    """The library's items, built at most once every 5 s for guests (one guest must not cost a full list per request)."""
    from .library import library_list
    now = time.monotonic()
    if _LIST[1] is None or now - _LIST[0] > 5:
        _LIST[:] = [now, [it for it in library_list()["items"] if not it.get("missing")]]  # guests never see a track without its file
    return _LIST[1]


def _items(s: dict) -> list:
    share_source.refresh(s)
    items = _library_items()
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
    s = _lookup(token, request)
    visitor = _visitor(request) or secrets.token_urlsafe(12)
    if s and shares.state(s) != "live":
        shares.note_late(s)
    if not s or shares.state(s) != "live" or not shares.open_visit(s, visitor):
        return HTMLResponse(_gone_page(token), status_code=404)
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


_FIELDS = ("id", "track_id", "youtube_id", "title", "subtitle", "filename", "artists", "album", "albums", "genres", "year",
           "duration", "updated_at", "created_at")


@router.get("/share/{token}/api/info")
def guest_info(token: str, request: Request):
    s = _share(token, request)
    items = [{k: it.get(k) for k in _FIELDS} for it in _items(s)]
    pl = db.get_playlist(s["ref"]) if s["kind"] == "playlist" and "track_ids" not in s else None
    st = s.get("stats", {})
    hearts = shares.hearts_of(st) if s.get("show_hearts", True) else {}
    visitor = _visitor(request)
    mine = shares.hearts_of(st, visitor) if s.get("show_hearts", True) and visitor else {}
    whole = {"count": shares.list_hearts(st), "mine": bool(visitor and shares.list_hearts(st, visitor))} if s.get("show_hearts", True) else None
    share_source.ensure_picture(s)
    version = shares._version(shares.image_path(token)) or s.get("copy_v", "")
    return {
        "token": token, "kind": s["kind"], "title": s.get("title") or (pl or {}).get("name") or "Shared",
        "description": "", "has_cover": bool(version), "cover_version": version or "1", "follow": bool(s.get("follow")),
        "expires": s.get("expires"), "ends_at": shares.ends_at(s), "duration": s["duration"], "allow_save": s.get("allow_save", False),
        "show_hearts": s.get("show_hearts", True), "hearts": hearts, "mine": mine, "list": whole, "items": items,
        "background": shares._bg(s),
    }


@router.post("/share/{token}/api/open")
def guest_open(token: str, request: Request):
    """The apps open a link (their own page, so not through /share/<token>/): counted like a page load."""
    s = _lookup(token, request)
    if s and shares.state(s) != "live":
        shares.note_late(s)
    if not s or shares.state(s) != "live" or not shares.open_visit(s, _visitor(request)):
        raise HTTPException(status_code=404, detail="This link has ended.")
    return {"ok": True}


@router.get("/share/{token}/api/background")
def guest_background(token: str, request: Request):
    """The link's background picture (its address carries the version, so it is kept for good)."""
    _share(token, request)
    path = shares.bg_image_path(token)
    if not path or not writeback.exists(path):
        raise HTTPException(status_code=404, detail="No picture.")
    return _forever(FileResponse(writeback.path(path), media_type="image/jpeg"))


def _forever(r: Response) -> Response:
    """Guest audio and covers: their addresses carry the track's version (?v=), so browsers and Cloudflare may keep
    them for good (docs/sharing.md, the cache rule). An ended link's copies may stay in a cache; that is accepted."""
    if 200 <= getattr(r, "status_code", 200) < 300:
        r.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    return r


def _pl_cover(pid: str) -> str:
    from ..store import playlist_cover_path
    return playlist_cover_path(pid) if _PL_ID.match(str(pid or "")) else "/nonexistent"  # an older link's ref unchecked


@router.get("/share/{token}/api/audio/{audio_id}")
def guest_audio(token: str, audio_id: int, request: Request, q: Optional[str] = Query(None)):
    s = _share(token, request, audio=True)
    _member(s, audio_id)
    if not shares.claim(s, _visitor(request)):  # a "once" link is used up by its first play
        raise HTTPException(status_code=404, detail="This link has ended.")
    from .library import library_audio
    return _forever(library_audio(audio_id, request, q, None))


@router.get("/share/{token}/api/cover/{audio_id}")
def guest_cover(token: str, audio_id: int, request: Request, s: Optional[int] = Query(None)):
    sh = _share(token, request, audio=True)
    _member(sh, audio_id)
    from .library import library_cover
    return _forever(library_cover(audio_id, s))


@router.get("/share/{token}/api/playlist-cover")
def guest_playlist_cover(token: str, request: Request, s: Optional[int] = Query(None)):
    """The Shared list's image (the name is older than Shared lists with their own images)."""
    return _forever(_image(_share(token, request), s))


@router.get("/share/{token}/api/envelope/{audio_id}")
def guest_envelope(token: str, audio_id: int, request: Request, spectrum: int = Query(0)):
    sh = _share(token, request, audio=True)
    _member(sh, audio_id)
    from .library import library_envelope
    return library_envelope(audio_id, spectrum)


@router.post("/share/{token}/api/listen")
def guest_listen(token: str, request: Request, body: dict = Body(...)):
    s = _share(token, request, audio=True)
    tid = str(body.get("track_id") or body.get("trackId") or "")  # trackId: the player's own listen report
    if tid and tid not in (s.get("track_ids") or []) and not any(tid in (it.get("track_id"), it.get("youtube_id")) for it in _items(s)):
        tid = ""  # not one of this list's tracks: its seconds count, no play under a made-up id
    shares.note(s, seconds=float(body.get("seconds") or 0), play=tid if body.get("played") else "")
    return {"ok": True}


@router.post("/share/{token}/api/heart")
def guest_heart(token: str, request: Request, body: dict = Body(...)):
    s = _share(token, request)
    if not s.get("show_hearts", True):
        raise HTTPException(status_code=404)
    track = shares.LIST if body.get("list") else str(body.get("track_id") or "")
    if track != shares.LIST and not any(track in (it.get("track_id"), it.get("youtube_id")) for it in _items(s)):
        raise HTTPException(status_code=404, detail="Not in this list.")
    visitor = _visitor(request)
    st = shares.heart(s, visitor, track, bool(body.get("on", True)))
    return {"hearts": shares.hearts_of(st), "mine": shares.hearts_of(st, visitor) if visitor else {},
            "list": {"count": shares.list_hearts(st), "mine": bool(visitor and shares.list_hearts(st, visitor))}}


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
