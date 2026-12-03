"""Sign-in, accounts and sessions (auth.py). The gate itself is the `auth_gate` middleware in app.py."""
from fastapi import APIRouter, Body, HTTPException, Request, Response
from .. import auth

router = APIRouter()
COOKIE = "ametone_session"


def current(request: Request):
    return getattr(request.state, "user", None)


def require_admin(request: Request) -> None:
    """Admins only, once sign-in is on (before that, everyone, as before)."""
    if auth.enabled():
        u = current(request)
        if not u or u["role"] != "admin":
            raise HTTPException(status_code=403, detail="Only an admin can do this.")


def _me(request: Request):
    u = current(request)
    if not u:
        raise HTTPException(status_code=401, detail="Sign in first.")
    return u


def _set_cookie(request: Request, response: Response, token: str) -> None:
    secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(COOKIE, token, max_age=auth.BROWSER_DAYS * 86400, httponly=True, samesite="lax", secure=secure, path="/")


def _guard(fn, *a, **kw):
    try:
        return fn(*a, **kw)
    except auth.AuthError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/auth/status")
def status(request: Request):
    u = current(request)
    return {"enabled": auth.enabled(), "user": u and {k: u[k] for k in ("id", "name", "role")}}


@router.post("/auth/setup")
def setup(request: Request, response: Response, body: dict = Body(...)):
    """The first admin account; it turns sign-in on. Allowed only while there is none."""
    if auth.enabled():
        raise HTTPException(status_code=409, detail="Sign-in is already set up.")
    _guard(auth.create_user, body.get("name"), body.get("password"), "admin")
    s = _guard(auth.sign_in, body.get("name"), body.get("password"), bool(body.get("app")), str(body.get("label") or ""))
    if not body.get("app"):
        _set_cookie(request, response, s["token"])
    return s


@router.post("/auth/login")
def login(request: Request, response: Response, body: dict = Body(...)):
    """`app: true` for an app: a year-long session whose token the app keeps (Bearer); otherwise a cookie."""
    try:
        s = auth.sign_in(body.get("name"), body.get("password"), bool(body.get("app")), str(body.get("label") or request.headers.get("user-agent", ""))[:80])
    except auth.AuthError as e:
        raise HTTPException(status_code=401, detail=str(e))
    if not body.get("app"):
        _set_cookie(request, response, s["token"])
    return s


@router.post("/auth/logout")
def logout(request: Request, response: Response):
    u = current(request)
    if u:
        auth.sign_out(u["session"])
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@router.post("/auth/password")
def change_password(request: Request, response: Response, body: dict = Body(...)):
    """Your own password; signs you out everywhere, then in again here."""
    u = _me(request)
    if not auth.check_password(u["id"], str(body.get("current") or "")):
        raise HTTPException(status_code=400, detail="The current password is wrong.")
    _guard(auth.update_user, u["id"], password=body.get("new"))
    s = _guard(auth.sign_in, u["name"], body.get("new"), bool(body.get("app")))
    if not body.get("app"):
        _set_cookie(request, response, s["token"])
    return s


@router.get("/auth/sessions")
def my_sessions(request: Request):
    u = _me(request)
    return {"current": u["session"], "sessions": auth.sessions(u["id"])}


@router.delete("/auth/sessions/{sid}")
def end_session(sid: str, request: Request):
    u = _me(request)
    auth.revoke(u["id"], sid)
    return {"ok": True}


@router.get("/auth/users")
def list_users(request: Request):
    require_admin(request)
    return {"users": auth.users()}


@router.post("/auth/users")
def add_user(request: Request, body: dict = Body(...)):
    require_admin(request)
    if not auth.enabled():
        raise HTTPException(status_code=409, detail="Set up sign-in (the first admin) first.")
    return _guard(auth.create_user, body.get("name"), body.get("password"), body.get("role") or "member")


@router.patch("/auth/users/{uid}")
def edit_user(uid: str, request: Request, body: dict = Body(...)):
    require_admin(request)
    return _guard(auth.update_user, uid, role=body.get("role"), password=body.get("password"))


@router.delete("/auth/users/{uid}")
def remove_user(uid: str, request: Request):
    require_admin(request)
    u = current(request)
    if u and u["id"] == uid:
        raise HTTPException(status_code=400, detail="You cannot remove your own account.")
    _guard(auth.delete_user, uid)
    return {"ok": True}
