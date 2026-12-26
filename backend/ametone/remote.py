"""Remote-library mode: a backend without a music folder uses another server's library. Library requests pass through
to it, previews and rendering stay here; the first answering address wins and stored answers serve while it is away."""
import hashlib
import json
import re
import logging
import os
import threading
import time
from typing import Optional
from urllib.parse import urlencode

import httpx
from fastapi import Request
from fastapi.responses import JSONResponse, Response, StreamingResponse
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool

from .own_tmp import own_tmp
from . import changes, settings

log = logging.getLogger("ametone.remote")

# Routes that belong to the library owner. Everything else (previews, search, downloads, settings) is local.
# "/shares" is the owner's side of Shared lists; guests open "/share/<token>/" on the owner itself.
PROXIED = ("/library", "/covers/", "/playlists", "/facets", "/pins", "/suggestions", "/save/peek", "/fx-presets", "/stats", "/cache-plan", "/playback", "/shares", "/changes", "/details", "/pictures/full")
# What Import asks about an opened source: answered where its file is (`owners`).
_SOURCE = ("/preview/info", "/preview/envelope", "/preview/focus", "/preview/segment", "/silence-info")
REPROBE_S = 60
PROBE_GAP_S = 10  # a request looks for the owner at most this often while it is away
STORE_CAP = 256 * 1024 ** 2  # offline answers (JSON, covers) kept on disk
STORE_MAX_ITEM = 8 * 1024 ** 2
# Hop-by-hop and per-connection headers are not passed on; cookies belong to this backend's origin, not the owner.
# Accept-Encoding too: httpx asks for what it can unpack (a proxy may answer in zstd, which it cannot).
_DROP_REQ = {"host", "connection", "keep-alive", "transfer-encoding", "te", "upgrade", "content-length", "accept-encoding",
             "cookie", "proxy-authorization", "cf-access-client-id", "cf-access-client-secret",
             "cf-connecting-ip", "x-forwarded-for", "x-real-ip", "forwarded"}  # the owner judges this backend, not a header
_DROP_RESP = {"connection", "keep-alive", "transfer-encoding", "te", "upgrade", "set-cookie"}

_root = ""
_lock = threading.Lock()
_state = {"active": None, "online": False, "checked": 0.0, "owner": None}
_client: Optional[httpx.AsyncClient] = None
_probing = threading.Lock()
_verified: set = set()  # addresses that answered as the bound server at the last look
_verified_at = 0.0      # when (the wall clock: a laptop may have slept and woken in another network)
VERIFY_S = 60
_health: dict = {}  # url -> {"ok", "ms", "error", "checked"}
_writes = 0


# ------------------------------------------------------------------------------------------------ configuration

def urls() -> list[str]:
    raw = settings.get_text("remote_urls")
    return [u.strip().rstrip("/") for u in raw.replace("\n", ",").split(",") if u.strip()]


def enabled(has_library: bool) -> bool:
    """Remote mode is on when addresses are set and this backend has no music folder of its own."""
    return not has_library and bool(urls())


def _tokens_path() -> Optional[str]:
    return os.path.join(_root, "servers.json") if _root else None


def _tokens() -> dict:
    """Per-address extra headers: {url: {"headers": [{"name", "value"}]}} (older files hold a Cloudflare Access token as {"id", "secret"}, read as its two headers). The first read after an upgrade copies the
    old global token onto every address once, so nothing disconnects."""
    path = _tokens_path()
    if not path:
        return {}
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except FileNotFoundError:
        cid, secret = settings.get_text("remote_access_id"), settings.get_text("remote_access_secret")
        data = {u: {"id": cid, "secret": secret} for u in urls()} if cid and secret else {}
        _write_tokens(data)
        return data
    except (OSError, ValueError):
        return {}


def _write_tokens(data: dict) -> None:
    path = _tokens_path()
    if not path:
        return
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    os.chmod(tmp, 0o600)
    os.replace(tmp, path)


def _session() -> dict:
    """This app's sign-in on the owner (when the owner has sign-in on): {"token", "user"}; one for all its addresses."""
    try:
        with open(os.path.join(_root, "session.json"), encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError, TypeError):
        return {}


def _write_session(data: Optional[dict]) -> None:
    path = os.path.join(_root, "session.json")
    if not data:
        try:
            os.remove(path)
        except OSError:
            pass
        return
    os.makedirs(_root, exist_ok=True)
    tmp = path + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f)
    os.replace(tmp, path)


def sign_in(name: str, password: str, code: str = "") -> dict:
    """Sign in to the owner as an app (a year-long token): at the first of its addresses that answers as that server.
    Raises remote_connect.Refused."""
    from . import remote_connect as rc
    for u in urls():
        seen = rc.look(u, _access(u))
        if seen["state"] != "ok" or not rc.is_ours(u, (seen["config"] or {}).get("server_id") or ""):
            continue
        s = rc.ask_session(u, _access(u), name, password, code)
        rc.bind(seen["config"].get("server_id") or "", u)
        _write_session(s)
        probe()
        return s.get("user") or {}
    raise rc.Refused("gone")


def sign_out() -> None:
    s = _session()
    if s.get("token"):
        for u in urls():
            if u not in _verified:
                continue
            try:
                httpx.post(u + "/auth/logout", headers=_auth(u), timeout=4.0)
                break
            except httpx.HTTPError:
                continue
    _write_session(None)
    probe()


def signed_in_user() -> Optional[dict]:
    return _session().get("user")


def _auth(url: str) -> dict:
    """Headers for one address: its extra headers (_access) plus this app's Ametone sign-in, when there is one and the
    address last answered as that server (remote_connect.py): another one never gets it."""
    h = _access(url)
    tok = _session().get("token")
    if tok and url in _verified:
        h["Authorization"] = f"Bearer {tok}"
    return h


CF_ID, CF_SECRET = "CF-Access-Client-Id", "CF-Access-Client-Secret"
_HEADER_NAME = re.compile(r"^[A-Za-z0-9-]{1,64}$")
_NOT_EXTRA = {"host", "authorization", "cookie", "content-length", "content-type", "transfer-encoding", "connection"}
_SECRET_WORDS = ("secret", "token", "key", "password", "auth")


def _headers_of(t: dict) -> list:
    """An address's extra headers as [{"name", "value"}] (the older {"id", "secret"} form too)."""
    if isinstance(t.get("headers"), list):
        return [h for h in t["headers"] if isinstance(h, dict) and h.get("name")]
    out = []
    if t.get("id"):
        out.append({"name": CF_ID, "value": t["id"]})
    if t.get("secret"):
        out.append({"name": CF_SECRET, "value": t["secret"]})
    return out


def is_secret(name: str) -> bool:
    """A header whose value is never sent back to the page (shown as dots)."""
    return any(w in name.lower() for w in _SECRET_WORDS)


def clean_headers(given, stored: Optional[list] = None) -> list:
    """Checked headers from the page: names are header tokens (not ones Ametone sets itself), values one line. A value
    of null keeps the stored value of that name. Raises settings.SettingError."""
    old = {h["name"].lower(): h.get("value", "") for h in (stored or [])}
    out, seen = [], set()
    for h in given or []:
        name = str((h or {}).get("name") or "").strip()
        if not name:
            continue
        if not _HEADER_NAME.match(name) or name.lower() in _NOT_EXTRA:
            raise settings.SettingError("That name can't be an extra header.")
        if name.lower() in seen:
            raise settings.SettingError("A header name is listed twice.")
        seen.add(name.lower())
        value = h.get("value")
        value = old.get(name.lower(), "") if value is None else str(value).strip()
        if "\r" in value or "\n" in value or len(value) > 4096:
            raise settings.SettingError("A header value must be one line.")
        out.append({"name": name, "value": value})
    return out


_declared_cache: list = [None, None]  # [mtime, data]


def declared_headers() -> dict:
    """Extra headers from AMETONE_REMOTE_HEADERS_FILE ({"https://address": {"Name": "value"}}), {url: {name: value}}.
    They win over the stored ones and are read again when the file changes."""
    path = os.environ.get("AMETONE_REMOTE_HEADERS_FILE", "").strip()
    if not path:
        return {}
    try:
        mtime = os.path.getmtime(path)
        if _declared_cache[0] != mtime:
            with open(path, encoding="utf-8") as f:
                raw = json.load(f)
            data = {}
            for u, hs in (raw.items() if isinstance(raw, dict) else []):
                if isinstance(hs, dict):
                    data[str(u).strip().rstrip("/")] = {str(k): str(v) for k, v in hs.items()
                                                        if _HEADER_NAME.match(str(k)) and str(k).lower() not in _NOT_EXTRA}
            _declared_cache[:] = [mtime, data]
        return _declared_cache[1] or {}
    except (OSError, ValueError) as e:
        log.error("AMETONE_REMOTE_HEADERS_FILE (%s) cannot be read: %s", path, e)
        return {}


def _access(url: str) -> dict:
    """Extra headers for one address (a Cloudflare Access token, or any proxy's), else the REMOTE_ACCESS_*
    environment token (Docker setups). A server without that proxy in front simply ignores them."""
    hs = {h["name"]: h.get("value", "") for h in _headers_of(_tokens().get(url) or {}) if h.get("value")}
    if not hs and settings.locked("remote_access_id"):
        cid, secret = settings.get_text("remote_access_id"), settings.get_text("remote_access_secret")
        if cid and secret:
            hs = {CF_ID: cid, CF_SECRET: secret}
    hs.update(declared_headers().get(url.rstrip("/"), {}))
    return hs


def init(cache_root: str) -> None:
    global _root
    _root = os.path.join(cache_root, "remote")
    os.makedirs(os.path.join(_root, "answers"), exist_ok=True)
    # Remove an older version's audio copies; the page's offline engine keeps tracks now.
    old = os.path.join(_root, "offline")
    if os.path.isdir(old):
        import shutil
        shutil.rmtree(old, ignore_errors=True)
        log.info("Removed the old offline audio copy (the app's offline storage replaces it)")


def status() -> dict:
    with _lock:
        return {"mode": "remote", "server": _state["active"], "online": _state["online"],
                "addresses": urls()}


def checked_once() -> bool:
    """The owner has been looked for at least once since start."""
    with _lock:
        return _state["checked"] > 0


def owner_config() -> Optional[dict]:
    with _lock:
        return _state["owner"]


# ---------------------------------------------------------------------------------------------------- probing

def _ask(u: str, timeout: float) -> Optional[dict]:
    """An address's /config when it is the server the addresses belong to, signed in when this app is. Looked at first
    without the sign-in, which is sent only once the id matches."""
    from . import remote_connect as rc
    _verified.discard(u)
    seen = rc.look(u, _access(u), timeout)
    if seen["state"] not in ("ok", "old", "newer"):
        return None
    cfg = seen["config"]
    if not rc.is_ours(u, cfg.get("server_id") or ""):
        return None
    _verified.add(u)
    if _session().get("token"):
        try:
            r = httpx.get(u + "/config", headers=_auth(u), timeout=max(timeout, 4.0))
            cfg = r.json() if r.status_code == 200 else None
        except (httpx.HTTPError, ValueError):
            cfg = None
    if not _is_owner(cfg):
        _verified.discard(u)
        return None
    rc.bind(cfg.get("server_id") or "", u)
    return cfg


def _moved_on() -> None:
    """REMOTE_URLS is set from outside, and none of its addresses is the server it was: it names another one now (or
    that server was set up anew). The sign-in stays with the old one."""
    from . import remote_connect as rc
    if rc.bound() and settings.locked("remote_urls"):
        log.info("REMOTE_URLS leads to another server than before.")
        _write_session(None)
        rc.unbind()


def probe() -> Optional[str]:
    """Try each address in order (home: 1 s, others: 4 s) and use the first that answers as the owner."""
    global _verified_at
    with _probing:
        found, owner = None, None
        for again in (False, True):
            for i, u in enumerate(urls()):
                owner = _ask(u, 1.0 if i == 0 else 4.0)
                if owner is not None:
                    found = u
                    break
            if found or again or not any(_other_server(u) for u in urls()):
                break
            _moved_on()
        _verified_at = time.time()
        with _lock:
            changed = found != _state["active"]
            _state.update(active=found, online=found is not None, checked=time.monotonic())
            if owner is not None:
                _state["owner"] = owner
        if changed:
            log.info("Library server: %s", found or "unreachable (offline)")
        return found


def _other_server(u: str) -> bool:
    from . import remote_connect as rc
    if not settings.locked("remote_urls") or not rc.bound():
        return False
    seen = rc.look(u, _access(u))
    return seen["state"] == "ok" and not rc.is_ours(u, (seen["config"] or {}).get("server_id") or "")


def _is_owner(cfg) -> bool:
    """An owner has a library; a Cloudflare login page or another remote backend does not count."""
    return isinstance(cfg, dict) and cfg.get("browser_download_mode") is False and not cfg.get("client") and cfg.get("library", {}).get("mode") != "remote"


_SAYS = {"none": "Not answering", "certificate": "Its certificate is not trusted", "login": "A login page is in front of it. Check its extra headers",
         "other": "Not an Ametone server", "home": "Its sign-in is off, so it answers only at its home address", "new": "Not set up yet",
         "client": "An Ametone client, not a server", "no-library": "Has no music library"}


def check(url: str, headers: Optional[dict] = None, timeout: float = 4.0) -> dict:
    """Does this address answer as the library server, and how fast (ms). `state`: remote_connect.look's, or
    "different": another server than the one the addresses belong to."""
    from . import remote_connect as rc
    url = url.rstrip("/")
    seen = rc.look(url, _access(url) if headers is None else headers, timeout)
    state, ms = seen["state"], seen["ms"]
    if state in ("ok", "old", "newer") and not rc.is_ours(url, seen["config"].get("server_id") or ""):
        return {"ok": False, "ms": ms, "state": "different", "error": "A different server"}
    ok = state in ("ok", "old", "newer")  # a version that does not match is the banner's to say (CompatBanner)
    return {"ok": ok, "ms": ms, "state": state, "error": None if ok else _SAYS.get(state)}


def check_all() -> None:
    """Test every address (Settings shows a dot and the time for each)."""
    for u in urls():
        res = check(u)
        with _lock:
            _health[u] = {**res, "checked": time.time()}


def servers() -> list[dict]:
    """The address list for Settings: order, token (secret never sent), health, and which one is in use."""
    tokens = _tokens()
    with _lock:
        active, health = _state["active"], dict(_health)
    out = []
    for u in urls():
        t = tokens.get(u) or {}
        h = health.get(u) or {}
        hs = _headers_of(t)
        shown = [{"name": h["name"], "value": None if is_secret(h["name"]) else h.get("value", ""), "set": bool(h.get("value"))} for h in hs]
        out.append({"url": u, "headers": shown, "fixed_headers": sorted(declared_headers().get(u, {})), "in_use": u == active,
                    "ok": h.get("ok"), "ms": h.get("ms"), "error": h.get("error"), "checked": h.get("checked")})
    return out


def set_servers(entries: list) -> None:
    """Store the ordered address list and each one's token. `access_secret`: absent or null keeps the stored one,
    "" clears it. Raises settings.SettingError on a bad list or when REMOTE_URLS locks it."""
    seen, clean = set(), []
    for e in entries:
        u = str((e or {}).get("url") or "").strip().rstrip("/")
        if not u.startswith(("http://", "https://")) or " " in u:
            raise settings.SettingError("That is not an address. Start it with http:// or https://")
        if u in seen:
            raise settings.SettingError("An address is listed twice.")
        seen.add(u)
        clean.append((u, e))
    old = _tokens()
    if not clean and urls():  # the last address goes: nothing is left of that server, its sign-in neither
        sign_out()
        from . import remote_connect
        remote_connect.unbind()
        with _lock:
            _state.update(active=None, online=False, owner=None)
    settings.update({"remote_urls": ", ".join(u for u, _ in clean) or None})
    new = {}
    for u, e in clean:
        stored = _headers_of(old.get(u) or {})
        if "headers" in e:
            hs = clean_headers(e.get("headers"), stored)
        else:  # an older page: the two Cloudflare fields
            cid = str(e.get("access_id") or "").strip()
            secret = e.get("access_secret")
            hs = clean_headers([{"name": CF_ID, "value": cid}, {"name": CF_SECRET, "value": secret}], stored) if cid or secret else []
        hs = [h for h in hs if h["value"]]
        if hs:
            new[u] = {"headers": hs}
    _write_tokens(new)
    with _lock:
        for u in list(_health):
            if u not in seen:
                _health.pop(u, None)


def _active() -> Optional[str]:
    with _lock:
        return _state["active"]


def loop() -> None:
    """Background: probe, test every address, move back home when it answers again."""
    while True:
        try:
            lst = urls()
            if lst:
                a = _active()
                if a != lst[0] or time.monotonic() - _state["checked"] > REPROBE_S * 5:
                    probe()
                check_all()
        except Exception as e:  # never let the loop die
            log.warning("remote loop: %s", e)
        time.sleep(REPROBE_S)


# --------------------------------------------------------------------------------------------- offline answers

def _key(request: Request) -> str:
    # The library list is kept whole: a `since` answer is merged into it (_send_library), and offline every
    # `since` request gets the whole list.
    q = sorted((k, v) for k, v in request.query_params.multi_items() if not (request.url.path == "/library" and k == "since"))
    return hashlib.sha1((request.url.path + "?" + urlencode(q)).encode()).hexdigest()


def _store(key: str, body: bytes, media_type: str) -> None:
    global _writes
    if len(body) > STORE_MAX_ITEM:
        return
    path = os.path.join(_root, "answers", key)
    try:
        for name, data in ((path, body), (path + ".type", media_type.encode())):
            tmp = own_tmp(name)
            with open(tmp, "wb") as f:
                f.write(data)
            os.replace(tmp, name)
    except OSError as e:
        log.debug("offline store: %s", e)
        return
    _writes += 1
    if _writes % 50 == 0:
        _prune_answers()


def _prune_answers() -> None:
    d = os.path.join(_root, "answers")
    files = []
    for name in os.listdir(d):
        if name.endswith(".type") or name.endswith(".tmp"):
            continue
        p = os.path.join(d, name)
        try:
            st = os.stat(p)
            files.append((st.st_mtime, st.st_size, p))
        except OSError:
            pass
    total = sum(s for _, s, _ in files)
    for _, size, p in sorted(files):
        if total <= STORE_CAP:
            break
        for f in (p, p + ".type"):
            try:
                os.remove(f)
            except OSError:
                pass
        total -= size


def _stored(key: str) -> Optional[Response]:
    path = os.path.join(_root, "answers", key)
    try:
        with open(path, "rb") as f:
            body = f.read()
        with open(path + ".type") as f:
            media_type = f.read()
    except OSError:
        return None
    if media_type.startswith("application/json") and not _readable_json(body):
        return None  # stored packed by an older version
    return Response(body, media_type=media_type, headers={"X-Ametone-Offline": "1"})


def _readable_json(body: bytes) -> bool:
    return body[:64].lstrip()[:1] in (b"{", b"[")


def _offline(request: Request) -> Response:
    if request.method == "GET":
        hit = _stored(_key(request))
        if hit:
            return hit
        return JSONResponse({"detail": "The library server can't be reached, and this isn't saved for offline use."},
                            status_code=503, headers={"X-Ametone-Offline": "1"})
    return JSONResponse({"detail": "The library server can't be reached, so changes can't be saved right now."},
                        status_code=503, headers={"X-Ametone-Offline": "1"})


# -------------------------------------------------------------------------------------------------------- proxy

EVENTS_SILENT_S = 40.0  # the owner is heard at least every 15 s


def _http() -> httpx.AsyncClient:
    global _client
    if _client is None:
        # Idle connections are let go after 30 s, before the server's 60 s, so none is used as the server closes it.
        _client = httpx.AsyncClient(timeout=httpx.Timeout(connect=4.0, read=600.0, write=600.0, pool=10.0),
                                    limits=httpx.Limits(keepalive_expiry=30.0))
    return _client


def proxied(path: str) -> bool:
    """A library route that goes to the owner. Only a plain path: one with ".", "..", empty parts or backslashes is
    never sent on, since the HTTP client would fold it into another route."""
    parts = path.split("/")[1:]
    if any(p in ("", ".", "..") or "\\" in p for p in parts[:-1]) or (parts and parts[-1] in (".", "..")) or "\\" in path:
        return False
    me = signed_in_user()
    if me and path == f"/users/{me.get('id')}/picture":  # the account this app is signed in with there
        return True
    return any(path == p.rstrip("/") or path.startswith(p.rstrip("/") + "/") for p in PROXIED)


def owners(path: str, query) -> bool:
    """What goes to the owner by what it is about: the pieces of a file for its library, and Import's questions about a
    source whose file is not here (a library track opened for editing: its original is with the owner)."""
    if query.get("library") and re.fullmatch(r"/uploads(/[0-9a-f]{24})?", path):
        return True
    source_id = query.get("source_id")
    if path not in _SOURCE or not source_id:
        return False
    from . import config, sources
    from .render import find_cache_file
    return bool(sources.valid_id(source_id)) and not find_cache_file(config.CACHE_DIR, source_id)


async def _look_again() -> Optional[str]:
    """Look for the owner again from a request, unless a look is running or just ended, so requests do not queue behind
    one another. The background loop and Retry keep looking."""
    with _lock:
        recent = time.monotonic() - _state["checked"] < PROBE_GAP_S
    if recent or _probing.locked():
        return _active()
    return await run_in_threadpool(probe)


async def forward(request: Request) -> Response:
    """Pass a library request to the owner (or answer it from the stored answers when no address answers)."""
    base = _active() or await _look_again()
    if base is not None and abs(time.time() - _verified_at) > VERIFY_S:
        base = await run_in_threadpool(probe)  # still that server? (this computer may be in another network by now)
    if base is None:
        return _offline(request)
    read = request.method in ("GET", "HEAD")
    size = request.headers.get("content-length")
    if not read and size is not None and size.isdigit() and int(size) <= RESEND_MAX:
        await request.body()  # kept, so it can be sent again
    resend = read or hasattr(request, "_body")
    for attempt in (0, 1, 2):
        try:
            return await _send(request, base)
        except _NOT_ANSWERED as e:
            log.info("library server %s did not answer (%s)", base, type(e).__name__)
            never_got_it = isinstance(e, (httpx.ConnectError, httpx.ConnectTimeout, httpx.WriteError)) or _closed_before_answer(e)
            if attempt >= 2 or not (read or never_got_it) or not resend:
                return _offline(request)
            if attempt == 0 and _closed_before_answer(e):
                continue  # a kept connection the server had just closed: the same address, on a new one
            with _lock:
                if _state["active"] == base:
                    _state["checked"] = time.monotonic() - PROBE_GAP_S  # it just failed: look again now
            base = await _look_again()
            if base is None:
                return _offline(request)
    return _offline(request)


_NOT_ANSWERED = (httpx.ConnectError, httpx.ConnectTimeout, httpx.ReadTimeout, httpx.RemoteProtocolError, httpx.ReadError, httpx.WriteError)
RESEND_MAX = 1024 ** 2  # bodies up to this size are kept so a request can be sent again; larger ones stream once


def _closed_before_answer(e: Exception) -> bool:
    """The server closed the connection before answering anything: it did not take the request."""
    return isinstance(e, httpx.RemoteProtocolError) and "without sending" in str(e)


async def _send_library(request: Request, base: str, headers: dict) -> Response:
    """GET /library: ask the owner only for what changed since the list kept here, keep the merged whole list, and
    give the page the owner's short answer when it has the same list, else the whole one (changes.py)."""
    key = _key(request)
    kept = None
    hit = _stored(key)
    if hit is not None:
        try:
            kept = json.loads(hit.body)
        except ValueError:
            kept = None
    params = {"since": kept["rev"]} if kept and kept.get("rev") else {}
    resp = await _http().get(base + "/library", params=params, headers=headers)
    if resp.status_code == 401 and ((owner_config() or {}).get("auth") or {}).get("user"):
        await run_in_threadpool(probe)
    if resp.status_code != 200:
        return Response(resp.content, status_code=resp.status_code, media_type=resp.headers.get("content-type"))
    part = resp.json()
    full = changes.merge(kept or {}, part) if "removed" in part else part
    _store(key, json.dumps(full).encode(), "application/json")
    page_has = request.query_params.get("since")
    if "removed" in part and kept and page_has and page_has == kept.get("rev"):
        return JSONResponse(part)
    return JSONResponse(full)


async def _until_silent(resp: httpx.Response):
    """The owner's event stream, ended when the owner goes away or is silent, so the page connects again."""
    try:
        async for part in resp.aiter_raw():
            yield part
    except httpx.TransportError as e:
        log.info("the library server's events stopped (%s)", type(e).__name__)


async def _send(request: Request, base: str) -> Response:
    headers = {k: v for k, v in request.headers.items() if k.lower() not in _DROP_REQ}
    if request.method == "GET" and request.url.path == "/library":
        headers.update(_auth(base))
        return await _send_library(request, base, headers)
    headers.update(_auth(base))
    kept = getattr(request, "_body", None)  # read whole by forward() when small enough to send again
    body = kept if kept is not None else request.stream() if request.method not in ("GET", "HEAD") else None
    events = request.url.path == "/playback/events"
    limits = httpx.Timeout(connect=4.0, read=EVENTS_SILENT_S, write=10.0, pool=10.0) if events else httpx.USE_CLIENT_DEFAULT
    req = _http().build_request(request.method, base + request.url.path, params=request.query_params.multi_items(),
                                headers=headers, content=body, timeout=limits)
    resp = await _http().send(req, stream=True)
    if resp.status_code == 401 and ((owner_config() or {}).get("auth") or {}).get("user"):
        await run_in_threadpool(probe)  # signed out there (the password changed, this device was removed): /config says so
    media = resp.headers.get("content-type", "")
    keep = request.method == "GET" and resp.status_code == 200 and request.url.path not in _SOURCE and (
        media.startswith("application/json") or media.startswith("image/"))
    out_headers = {k: v for k, v in resp.headers.items() if k.lower() not in _DROP_RESP}
    if keep:
        body_bytes = await resp.aread()  # decoded: drop the encoding headers that described the raw bytes
        await resp.aclose()
        for h in ("content-encoding", "content-length"):
            out_headers.pop(h, None)
        _store(_key(request), body_bytes, media)
        return Response(body_bytes, status_code=resp.status_code, headers=out_headers)
    return StreamingResponse(_until_silent(resp) if events else resp.aiter_raw(), status_code=resp.status_code, headers=out_headers,
                             background=BackgroundTask(resp.aclose))


# ------------------------------------------------------------------------------------------------- save

class UploadError(RuntimeError):
    """A save into the owner's library failed; the message is one plain sentence for the UI."""


class _Counting:
    """A file object that reports how much of the upload has been read. It passes on the file's own `fileno`, `seek`
    and `tell`, so httpx knows its size and the upload states its length: the owner refuses one that does not (411, `upload_limits` in app.py; without these every save into another server's library failed)."""

    def __init__(self, f, total: int, seen: list, on_progress):
        self.f, self.total, self.seen, self.on_progress = f, max(total, 1), seen, on_progress

    def fileno(self) -> int:
        return self.f.fileno()

    def seek(self, offset: int, whence: int = 0) -> int:
        return self.f.seek(offset, whence)

    def tell(self) -> int:
        return self.f.tell()

    def read(self, n: int = -1) -> bytes:
        data = self.f.read(n)
        self.seen[0] += len(data)
        self.on_progress(min(99.0, 100.0 * self.seen[0] / self.total))
        return data


def upload_track(info: dict, audio_path: str, original_path: Optional[str], on_progress) -> dict:
    """Save a track rendered here into the owner's library (`POST /library/upload`), with the source only when the owner
    lacks it. Raises UploadError with a plain sentence when the owner cannot be reached or refuses."""
    base = _active() or probe()
    if not base:
        raise UploadError("The library server can't be reached, so the track can't be saved right now.")
    try:
        r = httpx.get(f"{base}/library/originals/{info['video_id']}", headers=_auth(base), timeout=15)
        need_original = r.status_code == 200 and not r.json().get("exists", False)
    except (httpx.HTTPError, ValueError):
        need_original = True
    send_original = bool(original_path and need_original and os.path.exists(original_path))
    total = os.path.getsize(audio_path) + (os.path.getsize(original_path) if send_original else 0)
    seen = [0]
    with open(audio_path, "rb") as a, (open(original_path, "rb") if send_original else _Null()) as o:
        files = {"audio": (os.path.basename(audio_path), _Counting(a, total, seen, on_progress))}
        if send_original:
            files["original"] = (os.path.basename(original_path), _Counting(o, total, seen, on_progress))
        try:
            resp = httpx.post(base + "/library/upload", data={"meta": json.dumps(info)}, files=files,
                              headers=_auth(base), timeout=httpx.Timeout(30.0, read=600.0, write=600.0))
        except httpx.HTTPError as e:
            probe()
            log.warning("Upload to the library server failed: %s", e, exc_info=True)
            raise UploadError("Uploading to the library server failed.") from e
    if resp.status_code != 200:
        try:
            detail = resp.json().get("detail")
        except ValueError:
            detail = None
        log.warning("The library server refused the track: %s %s", resp.status_code, detail)
        raise UploadError("The library server did not accept the track.")
    on_progress(100.0)
    return resp.json()


class _Null:
    def __enter__(self):
        return None

    def __exit__(self, *exc):
        return False
