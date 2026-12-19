"""Server storage, settings, remote library servers, effect presets, the device cache plan."""
import os
import threading
from fastapi import APIRouter, Body, HTTPException, Query
from typing import Optional
from .. import compact, fx_presets, preview_chunks, remote, remote_connect, settings
from ..config import BROWSER_DOWNLOAD_MODE, HOT_DIR, cache_on_library_drive, hot_cache_bytes, remote_mode
from ..hotcache import _js_encode_uri_component, compute_cache_plan, refresh_hot_cache
from ..store import _require_library

router = APIRouter()


@router.get("/cache/status")
def cache_status():
    """Current on-disk state of the SSD hot tier."""
    _require_library()
    used = count = 0
    for f in os.listdir(HOT_DIR):
        try:
            used += os.path.getsize(os.path.join(HOT_DIR, f))
            count += 1
        except OSError:
            pass
    return {"budget": hot_cache_bytes(), "used": used, "tracks": count, "same_drive": cache_on_library_drive(),
            "compact": compact.status(),
            "preview": {"used": preview_chunks.usage(), "budget": preview_chunks.cache_cap()}}


@router.post("/opened-file")
def opened_file_details(payload: dict = Body(...)):
    """What an audio file opened with the desktop app is (DSK-24). Only that app's own server answers."""
    from .. import opened_file
    if not os.environ.get("AMETONE_LAUNCH_TOKEN"):
        raise HTTPException(status_code=404)
    try:
        return opened_file.describe(str(payload.get("path") or ""))
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/fx-presets")
def get_fx_presets():
    """The user's EQ profiles and Looks, the Looks order and the hidden built-in Looks."""
    return fx_presets.load()


@router.put("/fx-presets")
def put_fx_presets(doc: dict = Body(...)):
    """Replace the whole presets document (the UI sends it back after each change)."""
    try:
        return fx_presets.save(doc)
    except fx_presets.PresetError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/settings")
def get_settings():
    """Every runtime setting: value, source (env/file/default) and whether the page may change it."""
    return {"settings": settings.describe()}


@router.patch("/settings")
def patch_settings(changes: dict = Body(...)):
    """Change settings (all or none); `null` resets one to its default. Env-set settings are refused."""
    try:
        result = settings.update(changes)
    except settings.SettingError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if "hot_cache_gb" in changes and not BROWSER_DOWNLOAD_MODE:
        threading.Thread(target=refresh_hot_cache, daemon=True).start()  # the new budget takes effect now
    if "preview_cache_gb" in changes:
        threading.Thread(target=preview_chunks.prune_now, daemon=True).start()
    if remote_mode() and changes.keys() & {"remote_urls", "remote_access_id", "remote_access_secret"}:
        threading.Thread(target=remote.probe, daemon=True).start()
    return {"settings": result}


@router.get("/remote/servers")
def remote_servers():
    """Library server addresses in order, each with its own Access token (secret never sent back) and health."""
    return {"servers": remote.servers(), "locked": settings.locked("remote_urls")}


@router.put("/remote/servers")
def remote_servers_put(payload: dict = Body(...)):
    """Replace the address list (order, tokens). Tests and re-probes the addresses in the background."""
    try:
        remote.set_servers(payload.get("servers") or [])
    except settings.SettingError as e:
        raise HTTPException(status_code=400, detail=str(e))

    def _after():
        remote.check_all()
        if remote_mode():
            remote.probe()
    threading.Thread(target=_after, daemon=True).start()
    return {"servers": remote.servers(), "locked": settings.locked("remote_urls")}


@router.post("/remote/signin")
def remote_signin(body: dict = Body(...)):
    """Sign this app in to the library server, when that server has sign-in on (remote.py)."""
    try:
        return {"user": remote.sign_in(str(body.get("name") or ""), str(body.get("password") or ""), str(body.get("code") or ""))}
    except remote_connect.Refused as e:
        said = {"wrong": "Wrong username or password.", "code": "This code does not work. Get a new one on the other device.",
                "client": remote_connect.CLIENT, "wait": "Too many tries. Try again later."}.get(e.why, "The library server does not answer.")
        raise HTTPException(status_code=429 if e.why == "wait" else 400, detail=said, headers={"Retry-After": str(e.seconds)} if e.seconds else None)


@router.post("/remote/connect")
def remote_connect_step(body: dict = Body(...)):
    """Connect to Your Server: `url`, its `headers`, and when asked `name` and `password` or a `code`; answers {"state"}.
    `hold` waits for /remote/connect/finish. Without `url`: sign in again to the server in use."""
    url = str(body.get("url") or "").strip().rstrip("/")
    if not url and remote_mode():
        try:
            return {"state": "connected", "user": remote.sign_in(str(body.get("name") or ""), str(body.get("password") or ""), str(body.get("code") or ""))}
        except remote_connect.Refused as e:
            return {"state": e.why, "seconds": e.seconds}
    if not url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="Start the address with http:// or https://")
    if settings.locked("remote_urls"):
        raise HTTPException(status_code=409, detail="Set by the REMOTE_URLS environment variable.")
    try:
        return remote_connect.connect(url, body.get("headers"), str(body.get("name") or ""), str(body.get("password") or ""),
                                      str(body.get("code") or ""), bool(body.get("hold")))
    except settings.SettingError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/remote/connect/finish")
def remote_connect_finish(body: dict = Body(...)):
    """`keep`: use the server reached with `hold`, else forget it (and sign out there)."""
    remote_connect.finish(bool(body.get("keep")))
    return {"ok": True}


@router.post("/remote/signout")
def remote_signout():
    remote.sign_out()
    return {"ok": True}


@router.post("/remote/check")
def remote_check():
    """Check Now: test every address, and pick the server again in remote mode."""
    if remote_mode():
        remote.probe()
    remote.check_all()
    return {"servers": remote.servers(), "locked": settings.locked("remote_urls")}


@router.post("/remote/test")
def remote_test(payload: dict = Body(...)):
    """Test one address with the extra headers typed in the form (a value of null: the stored one)."""
    url = str(payload.get("url") or "").strip().rstrip("/")
    if not url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="Start the address with http:// or https://")
    stored = remote._headers_of(remote._tokens().get(url) or {})
    try:
        if "headers" in payload:
            hs = remote.clean_headers(payload.get("headers"), stored)
        else:  # an older page: the two Cloudflare fields
            hs = remote.clean_headers([{"name": remote.CF_ID, "value": payload.get("access_id") or ""},
                                       {"name": remote.CF_SECRET, "value": payload.get("access_secret")}], stored)
    except settings.SettingError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return remote.check(url, headers={h["name"]: h["value"] for h in hs if h["value"]})


@router.post("/cache/refresh")
def cache_refresh():
    """Recompute the plan and sync the SSD hot tier now."""
    _require_library()
    return refresh_hot_cache()


@router.get("/cache-plan")
def cache_plan(budget_gb: Optional[float] = Query(None, ge=0, le=1000)):
    """Tracks a device should keep (Favorites, most played, recent, as the hot tier); `v` carries the version, so a
    rebuilt track is fetched again."""
    _require_library()
    return {"tracks": [
        {"id": p["id"], "track_id": p["track_id"],
         "url": f"/library/{p['id']}/audio?v={_js_encode_uri_component(p['updated_at'] or '')}",
         "size": p["size"]}
        for p in compute_cache_plan(None if budget_gb is None else int(budget_gb * 1024 ** 3))]}
