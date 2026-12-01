"""Remote-library mode (docs/desktop-and-storage.md, build step 1).

A backend without a music folder of its own can use the library of another Youtify server (the owner). The UI
still talks only to this backend: library, playlist, facet and suggestion requests are passed through to the
owner, while previews, downloads and rendering stay local.

- Addresses: `remote_urls` lists the owner's addresses in order (local network ones first). The first one that
  answers `GET /config` is used. While on a later address (or offline) the list is probed again every 60 s, and
  right away when a request cannot connect, so the backend moves back to the first address on its own.
- Sign-in: the Cloudflare Access service token (`remote_access_id` / `remote_access_secret`) is sent to every
  address. It never reaches the UI.
- Offline: JSON and image answers of library GETs are kept on disk, and served (marked `X-Youtify-Offline: 1`)
  when no address answers. Changes are refused while offline.
- Offline copy: the owner's cache plan (favorites, most played, recent), sized by this backend's `hot_cache_gb`,
  is downloaded under `<cache>/hot/remote`. Playback prefers it, online or not.
"""
import hashlib
import json
import logging
import os
import threading
import time
from typing import Optional
from urllib.parse import urlencode

import httpx
from fastapi import Request
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool

import settings

log = logging.getLogger("youtify.remote")

# Routes that belong to the library owner. Everything else (previews, search, downloads, settings) is local.
PROXIED = ("/library", "/playlists", "/facets", "/suggestions", "/save/peek", "/fx-presets", "/stats")
REPROBE_S = 60
STORE_CAP = 256 * 1024 ** 2  # offline answers (JSON, covers) kept on disk
STORE_MAX_ITEM = 8 * 1024 ** 2
# Hop-by-hop and per-connection headers are not passed on; cookies belong to this backend's origin, not the owner.
_DROP_REQ = {"host", "connection", "keep-alive", "transfer-encoding", "te", "upgrade", "content-length",
             "cookie", "proxy-authorization", "cf-access-client-id", "cf-access-client-secret"}
_DROP_RESP = {"connection", "keep-alive", "transfer-encoding", "te", "upgrade", "set-cookie"}

_root = ""
_lock = threading.Lock()
_state = {"active": None, "online": False, "checked": 0.0, "owner": None}
_client: Optional[httpx.AsyncClient] = None
_probing = threading.Lock()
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
    """Per-address Cloudflare Access tokens: {url: {"id", "secret"}}. The first read after an upgrade copies the old
    global token onto every address once, so nothing disconnects."""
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


def _auth(url: str) -> dict:
    """Access headers for one address: its own token, else the REMOTE_ACCESS_* environment token (Docker setups).
    A server without Cloudflare Access in front simply ignores them."""
    t = _tokens().get(url) or {}
    cid, secret = t.get("id") or "", t.get("secret") or ""
    if not (cid and secret) and settings.locked("remote_access_id"):
        cid, secret = settings.get_text("remote_access_id"), settings.get_text("remote_access_secret")
    if not (cid and secret):
        return {}
    return {"CF-Access-Client-Id": cid, "CF-Access-Client-Secret": secret}


def init(cache_root: str) -> None:
    global _root
    _root = os.path.join(cache_root, "remote")
    for d in ("answers", "offline"):
        os.makedirs(os.path.join(_root, d), exist_ok=True)


def status() -> dict:
    with _lock:
        return {"mode": "remote", "server": _state["active"], "online": _state["online"],
                "addresses": urls()}


def owner_config() -> Optional[dict]:
    with _lock:
        return _state["owner"]


# ---------------------------------------------------------------------------------------------------- probing

def probe() -> Optional[str]:
    """Try each address in order (home: 1 s, others: 4 s) and use the first owner that answers."""
    with _probing:
        found, owner = None, None
        for i, u in enumerate(urls()):
            try:
                r = httpx.get(u + "/config", headers=_auth(u), timeout=1.0 if i == 0 else 4.0)
                cfg = r.json() if r.status_code == 200 else None
            except (httpx.HTTPError, ValueError):
                cfg = None
            if _is_owner(cfg):
                found, owner = u, cfg
                break
        with _lock:
            changed = found != _state["active"]
            _state.update(active=found, online=found is not None, checked=time.monotonic())
            if owner is not None:
                _state["owner"] = owner
        if changed:
            log.info("Library server: %s", found or "unreachable (offline)")
        return found


def _is_owner(cfg) -> bool:
    """An owner has a library; a Cloudflare login page or another remote backend does not count."""
    return isinstance(cfg, dict) and cfg.get("browser_download_mode") is False and cfg.get("library", {}).get("mode") != "remote"


def check(url: str, headers: Optional[dict] = None, timeout: float = 4.0) -> dict:
    """Does this address answer as a library owner, and how fast (ms)."""
    t0 = time.monotonic()
    try:
        r = httpx.get(url.rstrip("/") + "/config", headers=_auth(url) if headers is None else headers, timeout=timeout)
        ms = round((time.monotonic() - t0) * 1000)
        if r.status_code in (401, 403):
            return {"ok": False, "ms": ms, "error": "Access denied: check the Access token"}
        cfg = r.json() if r.status_code == 200 else None
        if _is_owner(cfg):
            return {"ok": True, "ms": ms, "error": None}
        return {"ok": False, "ms": ms, "error": "Answers, but it is not a Youtify library server"}
    except (httpx.HTTPError, ValueError) as e:
        return {"ok": False, "ms": None, "error": "Not answering" if isinstance(e, httpx.HTTPError) else str(e)}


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
        out.append({"url": u, "access_id": t.get("id") or "", "has_secret": bool(t.get("secret")), "in_use": u == active,
                    "ok": h.get("ok"), "ms": h.get("ms"), "error": h.get("error"), "checked": h.get("checked")})
    return out


def set_servers(entries: list) -> None:
    """Store the ordered address list and each one's token. `access_secret`: absent or null keeps the stored one,
    "" clears it. Raises settings.SettingError on a bad list or when REMOTE_URLS locks it."""
    seen, clean = set(), []
    for e in entries:
        u = str((e or {}).get("url") or "").strip().rstrip("/")
        if not u.startswith(("http://", "https://")) or " " in u:
            raise settings.SettingError(f"Not an address: {u or '(empty)'}. Start it with http:// or https://")
        if u in seen:
            raise settings.SettingError(f"{u} is listed twice")
        seen.add(u)
        clean.append((u, e))
    settings.update({"remote_urls": ", ".join(u for u, _ in clean) or None})
    old = _tokens()
    new = {}
    for u, e in clean:
        cid = str(e.get("access_id") or "").strip()
        secret = e.get("access_secret")
        secret = (old.get(u) or {}).get("secret", "") if secret is None else str(secret).strip()
        if cid or secret:
            new[u] = {"id": cid, "secret": secret}
    _write_tokens(new)
    with _lock:
        for u in list(_health):
            if u not in seen:
                _health.pop(u, None)


def _active() -> Optional[str]:
    with _lock:
        return _state["active"]


def loop(budget_bytes) -> None:
    """Background: probe, keep the offline copy in sync, move back home when it answers again."""
    last_sync = 0.0
    while True:
        try:
            lst = urls()
            if lst:
                a = _active()
                if a != lst[0] or time.monotonic() - _state["checked"] > REPROBE_S * 5:
                    probe()
                check_all()
                if _active() and time.monotonic() - last_sync > 1800:
                    sync_offline(budget_bytes())
                    last_sync = time.monotonic()
        except Exception as e:  # never let the loop die
            log.warning("remote loop: %s", e)
        time.sleep(REPROBE_S)


# --------------------------------------------------------------------------------------------- offline answers

def _key(request: Request) -> str:
    q = sorted(request.query_params.multi_items())
    return hashlib.sha1((request.url.path + "?" + urlencode(q)).encode()).hexdigest()


def _store(key: str, body: bytes, media_type: str) -> None:
    global _writes
    if len(body) > STORE_MAX_ITEM:
        return
    path = os.path.join(_root, "answers", key)
    try:
        with open(path + ".tmp", "wb") as f:
            f.write(body)
        with open(path + ".type.tmp", "w") as f:
            f.write(media_type)
        os.replace(path + ".tmp", path)
        os.replace(path + ".type.tmp", path + ".type")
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
    return Response(body, media_type=media_type, headers={"X-Youtify-Offline": "1"})


def _offline(request: Request) -> Response:
    if request.method == "GET":
        if request.url.path.endswith("/audio"):
            hit = _offline_audio(request)
            if hit:
                return hit
        hit = _stored(_key(request))
        if hit:
            return hit
        return JSONResponse({"detail": "The library server can't be reached, and this isn't saved for offline use."},
                            status_code=503, headers={"X-Youtify-Offline": "1"})
    return JSONResponse({"detail": "The library server can't be reached, so changes can't be saved right now."},
                        status_code=503, headers={"X-Youtify-Offline": "1"})


# ------------------------------------------------------------------------------------------------ offline copy

def _index_path() -> str:
    return os.path.join(_root, "offline", "index.json")


def _index() -> dict:
    try:
        with open(_index_path()) as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _write_index(idx: dict) -> None:
    with open(_index_path() + ".tmp", "w") as f:
        json.dump(idx, f)
    os.replace(_index_path() + ".tmp", _index_path())


_EXT = {"audio/flac": ".flac", "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/mpeg": ".mp3"}


def sync_offline(budget: int) -> dict:
    """Download the owner's cache plan (within this backend's budget) and drop tracks that left it."""
    base = _active()
    if not base:
        return offline_status(budget)
    gb = budget / 1024 ** 3
    r = httpx.get(base + "/cache-plan", params={"budget_gb": repr(gb)}, headers=_auth(base), timeout=15)
    r.raise_for_status()
    plan = r.json().get("tracks", [])
    idx = _index()
    want, used = {}, 0
    for p in plan:
        if used + p["size"] > budget:
            continue
        want[str(p["id"])] = p
        used += p["size"]
    d = os.path.join(_root, "offline")
    for tid in list(idx):
        if tid not in want:
            try:
                os.remove(os.path.join(d, idx[tid]["file"]))
            except OSError:
                pass
            del idx[tid]
    _write_index(idx)
    for tid, p in want.items():
        have = idx.get(tid)
        if have and have.get("url") == p["url"] and os.path.exists(os.path.join(d, have["file"])):
            continue
        try:
            with httpx.stream("GET", base + p["url"], headers=_auth(base), timeout=60) as resp:
                resp.raise_for_status()
                media = resp.headers.get("content-type", "audio/mpeg").split(";")[0]
                name = tid + _EXT.get(media, ".audio")
                tmp = os.path.join(d, name + ".tmp")
                with open(tmp, "wb") as f:
                    for chunk in resp.iter_bytes():
                        f.write(chunk)
                os.replace(tmp, os.path.join(d, name))
            if have and have["file"] != name:
                try:
                    os.remove(os.path.join(d, have["file"]))
                except OSError:
                    pass
            idx[tid] = {"url": p["url"], "file": name, "media": media, "size": os.path.getsize(os.path.join(d, name))}
            _write_index(idx)
        except (httpx.HTTPError, OSError) as e:
            log.warning("offline copy: track %s failed: %s", tid, e)
    return offline_status(budget)


def offline_status(budget: int) -> dict:
    idx = _index()
    return {"budget": budget, "used": sum(v.get("size", 0) for v in idx.values()), "tracks": len(idx)}


def _offline_audio(request: Request, require_version: bool = False) -> Optional[Response]:
    """The offline copy of /library/{id}/audio. Online, only when it is the version asked for (same ?v=)."""
    parts = request.url.path.strip("/").split("/")
    if len(parts) != 3 or parts[0] != "library" or parts[2] != "audio":
        return None
    have = _index().get(parts[1])
    if not have:
        return None
    if require_version:
        want = request.url.path + ("?" + request.url.query if request.url.query else "")
        if "v=" in request.url.query and want != have["url"]:
            return None
    path = os.path.join(_root, "offline", have["file"])
    if not os.path.exists(path):
        return None
    return FileResponse(path, media_type=have.get("media", "audio/mpeg"))


# -------------------------------------------------------------------------------------------------------- proxy

def _http() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=httpx.Timeout(connect=4.0, read=600.0, write=600.0, pool=10.0))
    return _client


def proxied(path: str) -> bool:
    return path.startswith(PROXIED)


async def forward(request: Request) -> Response:
    """Pass a library request to the owner (or answer it from the offline copy)."""
    if request.method == "GET":
        local = _offline_audio(request, require_version=True)
        if local:
            return local
    base = _active()
    if base is None:
        base = await run_in_threadpool(probe)
        if base is None:
            return _offline(request)
    retry = request.method in ("GET", "HEAD")
    for attempt in (0, 1):
        try:
            return await _send(request, base)
        except (httpx.ConnectError, httpx.ConnectTimeout, httpx.RemoteProtocolError) as e:
            log.info("library server %s did not answer (%s)", base, type(e).__name__)
            base = await run_in_threadpool(probe)
            if base is None or not retry or attempt:
                return _offline(request)
    return _offline(request)


async def _send(request: Request, base: str) -> Response:
    headers = {k: v for k, v in request.headers.items() if k.lower() not in _DROP_REQ}
    headers.update(_auth(base))
    body = request.stream() if request.method not in ("GET", "HEAD") else None
    req = _http().build_request(request.method, base + request.url.path, params=request.query_params.multi_items(),
                                headers=headers, content=body)
    resp = await _http().send(req, stream=True)
    media = resp.headers.get("content-type", "")
    keep = request.method == "GET" and resp.status_code == 200 and (
        media.startswith("application/json") or media.startswith("image/"))
    out_headers = {k: v for k, v in resp.headers.items() if k.lower() not in _DROP_RESP}
    if keep:
        body_bytes = await resp.aread()  # decoded: drop the encoding headers that described the raw bytes
        await resp.aclose()
        for h in ("content-encoding", "content-length"):
            out_headers.pop(h, None)
        _store(_key(request), body_bytes, media)
        return Response(body_bytes, status_code=resp.status_code, headers=out_headers)
    return StreamingResponse(resp.aiter_raw(), status_code=resp.status_code, headers=out_headers,
                             background=BackgroundTask(resp.aclose))


# ------------------------------------------------------------------------------------------------- save (step 2)

class UploadError(RuntimeError):
    """A save into the owner's library failed; the message is one plain sentence for the UI."""


class _Counting:
    """A file object that reports how much of the upload has been read."""

    def __init__(self, f, total: int, seen: list, on_progress):
        self.f, self.total, self.seen, self.on_progress = f, max(total, 1), seen, on_progress

    def read(self, n: int = -1) -> bytes:
        data = self.f.read(n)
        self.seen[0] += len(data)
        self.on_progress(min(99.0, 100.0 * self.seen[0] / self.total))
        return data


def upload_track(info: dict, audio_path: str, original_path: Optional[str], on_progress) -> dict:
    """Save a locally rendered track into the owner's library (`POST /library/upload`).

    The source audio goes along only when the owner has not archived it yet. Raises UploadError with a plain
    sentence when the owner can't be reached or refuses.
    """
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
            raise UploadError(f"Uploading to the library server failed ({type(e).__name__}).") from e
    if resp.status_code != 200:
        try:
            detail = resp.json().get("detail")
        except ValueError:
            detail = None
        raise UploadError(f"The library server refused the track: {detail or resp.status_code}")
    on_progress(100.0)
    return resp.json()


class _Null:
    def __enter__(self):
        return None

    def __exit__(self, *exc):
        return False
