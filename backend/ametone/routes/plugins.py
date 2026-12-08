"""Settings › Plugins: installed source plugins, turning sources on and off, adding, updating, removing, restarting.

Adding, updating and removing run pip on the server, which is the same as running code there. With sign-in on they
are for admins; before that they are allowed from this machine (the desktop app, a dev
setup) or when the server sets AMETONE_ALLOW_PLUGIN_INSTALL=1. AMETONE_PLUGINS in the server's environment always
works. Turning a source on or off is allowed to anyone who can open Settings.
"""
import ipaddress
import os
from fastapi import APIRouter, Body, HTTPException, Request
from .. import plugins

router = APIRouter()


def may_install(request: Request) -> bool:
    from .. import auth
    if auth.enabled():  # sign-in is on: admins, from anywhere
        u = getattr(request.state, "user", None)
        return bool(u and u["role"] == "admin")
    if os.environ.get("AMETONE_ALLOW_PLUGIN_INSTALL", "").strip().lower() in ("1", "true", "yes"):
        return True
    # Through a proxy or tunnel on this machine (cloudflared, nginx) the internet would arrive from loopback: a request
    # that carries a forwarding header is never this machine (installing runs code on the server).
    if any(request.headers.get(h) for h in ("cf-connecting-ip", "x-forwarded-for", "x-real-ip", "forwarded")):
        return False
    host = request.client.host if request.client else ""
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return host in ("localhost", "testclient")


def _guard(request: Request):
    if not may_install(request):
        raise HTTPException(status_code=403, detail="Adding, updating and removing plugins is turned off on this server. "
                            "Set AMETONE_PLUGINS (or AMETONE_ALLOW_PLUGIN_INSTALL=1) in its environment.")


@router.get("/plugins")
def _state(request: Request) -> dict:
    # Every answer carries can_install: the page takes each answer as the new state, and without it the Add field
    # greyed out after Dismiss until a reload (2026-12-06).
    return {**plugins.status(), "can_install": may_install(request)}


def get_plugins(request: Request):
    return _state(request)


@router.post("/plugins/add")
def add_plugin(request: Request, body: dict = Body(...)):
    _guard(request)
    try:
        started = plugins.add(str(body.get("spec") or ""))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not started:
        raise HTTPException(status_code=409, detail="Another plugin change is still running.")
    return _state(request)


@router.post("/plugins/remove")
def remove_plugin(request: Request, body: dict = Body(...)):
    _guard(request)
    try:
        started = plugins.remove(str(body.get("package") or ""))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not started:
        raise HTTPException(status_code=409, detail="Another plugin change is still running.")
    return _state(request)


@router.post("/plugins/dismiss")
def dismiss_plugin(request: Request, body: dict = Body(...)):
    """Forget a failed install (its row goes away)."""
    _guard(request)
    plugins.dismiss(str(body.get("package") or ""))
    return _state(request)


@router.get("/plugins/log")
def plugin_log(request: Request, package: str):
    """The full pip or load log behind a failed row (Details)."""
    _guard(request)
    return {"package": package, "log": plugins.failure_log(package)}


@router.post("/plugins/update")
def update_plugin(request: Request, body: dict = Body(...)):
    """Install the newest release shown on one plugin's row (never all at once, never by itself)."""
    _guard(request)
    try:
        started = plugins.update(str(body.get("package") or ""))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not started:
        raise HTTPException(status_code=409, detail="Another plugin change is still running.")
    return _state(request)


@router.patch("/plugins")
def patch_plugins(request: Request, body: dict = Body(...)):
    for sid, on in (body.get("sources") or {}).items():
        plugins.set_enabled(str(sid), bool(on))
    return _state(request)


@router.post("/plugins/restart")
def restart(request: Request):
    _guard(request)
    plugins.restart()
    return {"restarting": True}
