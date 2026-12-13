"""Connecting this app to a library server (docs/spec/desktop.md DSK-20 to DSK-22): what answers at an address, signing
in there, and which server the stored addresses belong to.

Nothing secret is sent before the address has answered as the right server. `look` asks `/config` with nothing but the
address's own extra headers. The stored addresses are bound to one server by its id (`server_id`, instance.py; kept in
`<cache>/remote/server.json`), so this app's sign-in never goes to another one, also when a laptop is in a network where
the same address belongs to somebody else's server.
"""
from __future__ import annotations

import json
import logging
import os
import ssl
import time
from typing import Optional

import httpx

from . import api, remote, settings
from .client_only import SAYS as CLIENT

log = logging.getLogger("ametone.remote")
_pending: Optional[dict] = None  # connected, and waiting for the page to switch to it (the app lets go of its folder)


# ---- Which server the addresses belong to ----

def _path() -> str:
    return os.path.join(remote._root, "server.json")


def bound() -> dict:
    """{"server_id", "urls"}: the server, and the addresses it has answered at. {} before the first answer."""
    try:
        with open(_path(), encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) and isinstance(d.get("urls"), list) else {}
    except (OSError, ValueError):
        return {}


def bind(server_id: str, url: str, fresh: bool = False) -> None:
    b = {} if fresh else bound()
    known = [] if fresh else b.get("urls", [])
    if b and b.get("server_id") == server_id and url in known:
        return
    os.makedirs(remote._root, exist_ok=True)
    tmp = _path() + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"server_id": server_id, "urls": [*known, *([] if url in known else [url])]}, f)
    os.replace(tmp, _path())


def unbind() -> None:
    try:
        os.remove(_path())
    except OSError:
        pass


def is_ours(url: str, server_id: str) -> bool:
    """Does this address lead to the server the stored addresses belong to? True while there is none yet. A server
    from before ids has none: then the address itself decides."""
    b = bound()
    if not b:
        return True
    if b.get("server_id"):
        return server_id == b["server_id"]
    return not server_id or url in b["urls"]


# ---- What answers at an address ----

def look(url: str, headers: Optional[dict] = None, timeout: float = 4.0) -> dict:
    """{"state", "ms", "config"}: "ok" (a library server, maybe one that wants a sign-in first), "none" (no answer),
    "certificate", "login" (a login page in front), "other" (not Ametone), "home" (its sign-in is off, so it answers
    only under its home address), "new" (not set up), "client" (it uses another server's library), "no-library",
    "old" or "newer" (the versions do not match)."""
    t0 = time.monotonic()
    out = {"state": "none", "ms": None, "config": None}
    try:
        r = httpx.get(url.rstrip("/") + "/config", headers=headers or {}, timeout=timeout)
    except httpx.HTTPError as e:
        if isinstance(e.__context__, ssl.SSLCertVerificationError) or "CERTIFICATE_VERIFY_FAILED" in str(e):
            out["state"] = "certificate"
        return out
    except (httpx.InvalidURL, ValueError):
        return out
    out["ms"] = round((time.monotonic() - t0) * 1000)
    try:
        cfg = r.json()
    except ValueError:
        cfg = None
    if r.status_code in (502, 503, 504, 530):  # a proxy whose server is not running
        return out
    if r.status_code == 403 and isinstance(cfg, dict) and "Sign-in is off" in str(cfg.get("detail")):
        return {**out, "state": "home"}
    if 300 <= r.status_code < 400 or r.status_code in (401, 403, 407):
        return {**out, "state": "login"}
    if r.status_code != 200 or not isinstance(cfg, dict) or not cfg.get("version") or not ("auth" in cfg or "library" in cfg):
        return {**out, "state": "other"}
    return {**out, "state": judge(cfg), "config": cfg}


def judge(cfg: dict) -> str:
    """A server's own /config: can this app use its library? Signed out it does not say whether it has one."""
    auth, mode = cfg.get("auth") or {}, (cfg.get("library") or {}).get("mode")
    if cfg.get("client") or mode == "remote":
        return "client"
    if auth.get("setup"):
        return "new"
    if mode == "none" or cfg.get("browser_download_mode"):
        return "no-library"
    return {"owner-old": "old", "owner-new": "newer"}.get(api.owner_compat(cfg.get("api")), "ok")


# ---- Signing in, and connecting ----

class Refused(Exception):
    """Why a sign-in did not work: "wrong", "code", "wait" (with `seconds`), "client", or "gone"."""

    def __init__(self, why: str, seconds: int = 0):
        super().__init__(why)
        self.why, self.seconds = why, seconds


def ask_session(url: str, headers: dict, name: str = "", password: str = "", code: str = "") -> dict:
    """Sign in at an address that was looked at just now: {"token", "user"}, a year-long app session."""
    from .instance import server_id
    me = {"app": True, "label": "Ametone Desktop", "device": server_id()}
    path, body = ("/auth/pair/claim", {"code": code}) if code else ("/auth/login", {"name": name, "password": password})
    try:
        r = httpx.post(url + path, json={**body, **me}, headers=headers, timeout=8.0)
    except httpx.HTTPError:
        raise Refused("gone")
    if r.status_code == 429:
        try:
            wait = int(r.headers.get("retry-after") or 60)
        except ValueError:
            wait = 60
        raise Refused("wait", wait)
    try:
        d = r.json()
    except ValueError:
        d = {}
    if r.status_code == 200 and d.get("token"):
        return {"token": d["token"], "user": d.get("user")}
    log.warning("Sign-in to the library server answered %s", r.status_code)
    if d.get("client"):
        raise Refused("client")
    if r.status_code >= 500:
        raise Refused("gone")
    raise Refused("code" if code else "wrong")


def _logout(url: str, headers: dict, token: str) -> None:
    try:
        httpx.post(url + "/auth/logout", headers={**headers, "Authorization": f"Bearer {token}"}, timeout=4.0)
    except httpx.HTTPError:
        pass


def connect(url: str, given: Optional[list], name: str = "", password: str = "", code: str = "", hold: bool = False) -> dict:
    """One step of Connect to Your Server: {"state"}: "connected", "sign-in" (it wants one; nothing was sent), or why
    not (`look`, `Refused`). Nothing is stored before it worked. `hold`: it worked, but wait for `finish` (the app
    still uses a folder on this computer). Raises settings.SettingError for headers that cannot be."""
    global _pending
    headers = remote.clean_headers(given, remote._headers_of(remote._tokens().get(url) or {}))
    send = {**{h["name"]: h["value"] for h in headers if h["value"]}, **remote.declared_headers().get(url, {})}
    seen = look(url, send, 8.0)
    signing = bool(code or (name and password))
    if seen["state"] != "ok":
        return {"state": "gone" if signing and seen["state"] == "none" else seen["state"]}
    cfg, session = seen["config"], None
    if (cfg.get("auth") or {}).get("enabled"):
        if not signing:
            return {"state": "sign-in"}
        try:
            session = ask_session(url, send, name, password, code)
        except Refused as e:
            return {"state": e.why, "seconds": e.seconds}
        # Signed in, it says what it holds.
        try:
            full = httpx.get(url + "/config", headers={**send, "Authorization": f"Bearer {session['token']}"}, timeout=8.0).json()
        except (httpx.HTTPError, ValueError):
            full = None
        state = judge(full) if isinstance(full, dict) and full.get("version") else "gone"
        if state != "ok":
            _logout(url, send, session["token"])
            return {"state": state}
    _pending = {"url": url, "headers": [h for h in headers if h["value"]], "server_id": cfg.get("server_id") or "", "session": session}
    if not hold:
        finish(True)
    return {"state": "connected", "user": (session or {}).get("user")}


def finish(keep: bool) -> None:
    """Store what `connect` reached, or let it go (its new session ends there too)."""
    global _pending
    p, _pending = _pending, None
    if not p:
        return
    if not keep:
        if p["session"]:
            _logout(p["url"], {h["name"]: h["value"] for h in p["headers"]}, p["session"]["token"])
        return
    same = bool(p["server_id"]) and bound().get("server_id") == p["server_id"]
    if not same:
        remote.sign_out()  # of the server used before
    others = [u for u in remote.urls() if u != p["url"]] if same else []
    tokens = {u: t for u, t in remote._tokens().items() if u in others}
    if p["headers"]:
        tokens[p["url"]] = {"headers": p["headers"]}
    settings.update({"remote_urls": ", ".join([p["url"], *others])})
    remote._write_tokens(tokens)
    bind(p["server_id"], p["url"], fresh=not same)
    remote._write_session(p["session"])
    remote.probe()
