"""The FastAPI app: lifespan, middleware, routers."""
import logging
import os
import re
import secrets
import sqlite3
import threading
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from . import compact, preview_chunks, remote, stats
from . import __version__
from . import folder as _folder
from fastapi.exception_handlers import http_exception_handler
from starlette.exceptions import HTTPException as StarletteHTTPException
from .config import plain_paths
from .config import BROWSER_DOWNLOAD_MODE, CACHE_ROOT, DIST_DIR, SERVE_UI, DOWNLOAD_DIR, META_DIR, PLAYLISTS_DIR, _ROOT_UI_FILES, db, log, remote_mode
from .hotcache import _hot_cache_loop, refresh_hot_cache
from .store import _abs, cleanup_stale_sidecars, heal_db_if_needed, remember_db_ident


@asynccontextmanager
async def lifespan(app: FastAPI):
    from . import auth, folder, plugins
    if not folder.at_start:
        auth.declare_admin(log)  # AMETONE_ADMIN_USER: the admin from the environment, before the setup code is shown
    if not folder.at_start and not _LAUNCH_TOKEN and not auth.enabled():
        auth.announce_setup_code(log)
    if folder.at_start:
        # The music folder's drive is not there yet: wait for it and start over (folder.py). Nothing is read or written.
        log.warning("%s Waiting for it: %s", folder.SAYS, DOWNLOAD_DIR)
        folder.wait_at_start(lambda: plugins.restart(0))
        yield
        return
    plugins.startup()  # AMETONE_PLUGINS / added plugins: install missing ones, or stage updates for the next start
    # Rebuild the DB index from the on-disk sidecars so the DB is fully
    # disposable. Globals below are defined later at module load but resolved
    # here at startup time.
    if not BROWSER_DOWNLOAD_MODE:
        from . import libraryLock
        from .instance import server_id
        libraryLock.acquire(DOWNLOAD_DIR, server_id())  # LibraryInUse stops the start, with who holds it
        try:
            cleanup_stale_sidecars()
            n = db.rebuild_from_sidecars(META_DIR, DOWNLOAD_DIR)
            p = db.rebuild_playlists_from_sidecars(PLAYLISTS_DIR)
            log.info("Library index: %d track(s), %d playlist(s) loaded from sidecars.", n, p)
            remember_db_ident()
            _follow_files()
        except Exception as e:
            log.warning("Startup library rebuild failed: %s", e)
        # SSD hot tier: initial sync + periodic refresh, off the request path.
        def _hot_start():
            try:
                st = refresh_hot_cache()
                log.info("Hot cache: %d track(s), %.1f MB.", st["tracks"], st["used"] / 1e6)
            except Exception as e:
                log.warning("Hot cache initial sync failed: %s", e)
            _hot_cache_loop()
        threading.Thread(target=_hot_start, daemon=True).start()
        compact.start(CACHE_ROOT, db.get_library, _abs)
        stats.init(DOWNLOAD_DIR, db.get_library)
        from . import trash
        trash.start()  # tracks 30 days in the Trash go for good (now and daily)
    else:
        # No music folder: remote-library mode, when addresses are set (now or later on the Settings page).
        def _remote_start():
            if remote_mode():
                remote.probe()
            remote.loop()
        threading.Thread(target=_remote_start, daemon=True).start()
    preview_chunks.init(CACHE_ROOT)
    yield
    from . import writeback
    stats.flush()  # the listens of the last seconds too
    writeback.flush()  # stopping: everything waiting reaches the library disk


def _follow_files() -> None:
    """Music files changed outside Ametone (library_files.py): one look now, then the system's change notices, and
    word of it to the open pages."""
    import asyncio
    from . import auth, folder, folder_watch, library_files, playback
    loop = asyncio.get_running_loop()

    def news(what: dict) -> None:
        # How many tracks lost their files is for those who can do something about it; everyone's list follows.
        def for_account(uid: str) -> dict:
            editor = not auth.enabled() or auth.at_least(auth.user_by_id(uid), "editor")
            return {**what, "lost": what.get("lost", 0) if editor else 0}
        loop.call_soon_threadsafe(playback.tell, "library", for_account)

    def look_at_all() -> None:
        try:
            library_files.look()
        except Exception as e:
            log.warning("Looking at the music files failed: %s", e, exc_info=True)

    def changed(away: bool) -> None:
        news({"away": away})
        if not away:
            library_files.soon([DOWNLOAD_DIR])
            folder_watch.start(DOWNLOAD_DIR, library_files.soon, folder_lost)
            threading.Thread(target=writeback_now, daemon=True).start()

    def writeback_now() -> None:
        from . import writeback
        writeback.flush()

    def folder_lost() -> None:
        if not folder.away():
            library_files.soon([DOWNLOAD_DIR])

    def first() -> None:
        look_at_all()
        library_files.on_news(news)  # from here on: never at the start
        folder_watch.start(DOWNLOAD_DIR, library_files.soon, folder_lost)
    folder.on_change(changed)
    threading.Thread(target=first, daemon=True, name="library-files").start()


class _HideKeys(logging.Filter):
    """The access log never shows a media key (`?key=`, `&key=`): it opens audio and covers for as long as its session
    lasts, and logs are read and kept by others (the desktop app's backend.log, Docker, a log service)."""
    _KEY = re.compile(r"([?&]key=)[^&\s]+")

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple):
            record.args = tuple(self._KEY.sub(r"\1***", a) if isinstance(a, str) else a for a in record.args)
        return True


logging.getLogger("uvicorn.access").addFilter(_HideKeys())



app = FastAPI(
    title="Ametone",
    description="Music library, player and importer",
    version=__version__,
    lifespan=lifespan,
    # The API pages (/docs, /redoc, /openapi.json) map every route for anyone who reaches the server: only on request.
    docs_url="/docs" if os.environ.get("AMETONE_API_DOCS") == "1" else None,
    redoc_url="/redoc" if os.environ.get("AMETONE_API_DOCS") == "1" else None,
    openapi_url="/openapi.json" if os.environ.get("AMETONE_API_DOCS") == "1" else None,
)


@app.exception_handler(StarletteHTTPException)
async def _errors_without_paths(request, exc):
    """Error messages name the server's folders by role, not by path (config.plain_paths)."""
    if isinstance(exc.detail, str):
        exc.detail = plain_paths(exc.detail)
    return await http_exception_handler(request, exc)


if SERVE_UI and os.path.isdir(os.path.join(DIST_DIR, "assets")):
    app.mount("/assets", StaticFiles(directory=os.path.join(DIST_DIR, "assets")), name="assets")
# Background Sound loops (frontend/public/ambient, docs/background-design.md), fetched only when it is on.
if SERVE_UI and os.path.isdir(os.path.join(DIST_DIR, "ambient")):
    app.mount("/ambient", StaticFiles(directory=os.path.join(DIST_DIR, "ambient")), name="ambient")


# The page may run only its own scripts (no inline ones, none from elsewhere), and is never framed: a slip that put
# user text into the page as markup could not run code (on the desktop app that would reach its file and plugin
# installs). Pictures may come from anywhere (search results show the source's thumbnails).
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src * data: blob:; "
       "media-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; font-src 'self' data:; "
       "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")
# The desktop app's own server (it has a launch token) serves one window on this computer, which also opens other
# people's share links as guests (docs/plan.md 26, SHR-25): there the page may fetch and play from other servers.
# Scripts stay its own files only, as everywhere; a server's page for browsers keeps connections to itself.
CSP_DESKTOP = CSP.replace("media-src 'self'", "media-src 'self' https: http:").replace("connect-src 'self'", "connect-src 'self' https: http:")


@app.middleware("http")
async def safety_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "same-origin")
    if response.headers.get("content-type", "").startswith("text/html"):
        response.headers.setdefault("Content-Security-Policy", CSP_DESKTOP if os.environ.get("AMETONE_LAUNCH_TOKEN") else CSP)
    return response


# Without explicit cache headers browsers heuristically cache the JS/CSS for
# days (10% of file age), so UI fixes don't reach clients until a hard reload.
# no-cache = revalidate every load; unchanged files still answer as cheap 304s.
@app.middleware("http")
async def static_revalidate(request, call_next):
    response = await call_next(request)
    path = request.url.path
    if (path == "/" or path.startswith("/assets")
            or path.lstrip("/") in _ROOT_UI_FILES):
        response.headers.setdefault("Cache-Control", "no-cache")
    return response


@app.exception_handler(_folder.FolderAway)
async def _folder_away(request, exc):
    from fastapi.responses import JSONResponse
    return JSONResponse({"detail": _folder.SAYS, "away": True}, status_code=503)


_LAUNCH_TOKEN = os.environ.get("AMETONE_LAUNCH_TOKEN", "")
_HEAL_PREFIXES = ("/library", "/playlists", "/facets", "/suggestions", "/cache", "/save")


@app.middleware("http")
async def heal_db_middleware(request, call_next):
    if not BROWSER_DOWNLOAD_MODE and request.url.path.startswith(_HEAL_PREFIXES):
        try:
            await run_in_threadpool(heal_db_if_needed)
        except Exception as e:
            log.warning("DB heal failed: %s", e)
    try:
        return await call_next(request)
    except sqlite3.OperationalError as e:
        if BROWSER_DOWNLOAD_MODE or "no such table" not in str(e):
            raise
        # Retrying call_next is unsafe once the body is consumed: heal, ask the client to retry.
        await run_in_threadpool(heal_db_if_needed, True)
        from fastapi.responses import JSONResponse
        return JSONResponse({"detail": "Library index was rebuilt. Please retry."}, status_code=503)


# Sign-in (auth.py): off until the first admin exists. Then every request needs a session (cookie, Bearer token, or a
# media key on media GETs), except the app's own files and /auth. The desktop app's local server is already closed to
# everyone but its window (launch_token), so it skips this. Defined before remote_library and launch_token, so it runs
# after them.
_PUBLIC_PREFIXES = ("/assets/", "/ambient/", "/auth/", "/share/")  # /share/: scoped by its token (routes/share.py)
_MEDIA_GET = re.compile(r"^/(library/[^/]+/(audio|cover)|covers/[^/]+|playlists/[^/]+/cover|facets/.+/cover|playback/events|users/[^/]+/picture|shares/[^/]+/image)$")
# Only admins change the server, once sign-in is on.
_ADMIN_WRITES = ("/settings", "/plugins", "/remote", "/library/discover", "/library/rebuild", "/library/rewrite-separator")
# Editors and admins change the shared library (docs/plan.md 20): import (links, search, preview, files), tag edits,
# reprocess, batch edit, delete, Browse pictures. Listeners play and keep their own lists, Favorites, pins and links.
_EDITOR = [(set(m.split()), re.compile(p)) for m, p in (
    ("GET HEAD", r"^/(info|search|source-search|source-items|yt-search|cache-status|silence-info|progress/[^/]+|preview/(info|envelope|segment))$"),
    ("POST", r"^/(upload|save|save/peek|preview/focus|preview-cache/clear)$"),
    ("POST", r"^/library/(upload|import|import/check|batch-edit|resolve|look)$"),
    ("POST", r"^/library/[^/]+/(edit-source|reprocess)$"),
    ("POST", r"^/library/trash/[^/]+/restore$"),
    ("GET HEAD", r"^/library/trash$"),
    ("POST PUT", r"^/uploads(/[^/]+)?$"),
    ("PATCH DELETE", r"^/library/[^/]+$"),
    ("PUT DELETE", r"^/facets/.+/cover$"),
)]


# Only admins delete for good (the Trash, docs/plan.md 24); editors move to the Trash and restore. What only an admin
# can change, only an admin reads (docs/spec/roles.md).
_ADMIN = [(set(m.split()), re.compile(p)) for m, p in (
    ("GET HEAD", r"^/(settings|remote/servers|plugins|plugins/log)$"),
    ("POST", r"^/(library/write-now|cache/refresh)$"),
    ("DELETE", r"^/library/trash/[^/]+$"),
    ("POST", r"^/library/trash/empty$"),
)]


def need(method: str, path: str) -> str:
    """The least role a request needs once sign-in is on: listener, editor or admin."""
    if method not in ("GET", "HEAD") and path.startswith(_ADMIN_WRITES):
        return "admin"
    if any(method in ms and rx.match(path) for ms, rx in _ADMIN):
        return "admin"
    if any(method in ms and rx.match(path) for ms, rx in _EDITOR):
        return "editor"
    return "listener"


def _not_your_role(role: str):
    from fastapi.responses import JSONResponse
    msg = "Only an admin can change the server." if role == "admin" else "Listeners can't change the library. An admin can make you an editor (Settings › Users)."
    return JSONResponse({"detail": msg}, status_code=403)


def _page_file(path: str) -> bool:
    """The page itself and its files, which say nothing about the library."""
    return path in ("/", "/sw.js") or path.lstrip("/") in _ROOT_UI_FILES or path.startswith(("/assets/", "/ambient/"))


_HOME_SUFFIXES = (".local", ".lan", ".home", ".home.arpa", ".internal", ".localdomain")


def _home_host(host: str) -> bool:
    """A name or address a home server is reached by: an IP address, localhost, a single-label name, a home suffix,
    the Public Address, or one listed in AMETONE_ALLOWED_HOSTS."""
    import ipaddress
    host = (host or "").strip().lower().rstrip(".")
    if host.startswith("[") and "]" in host:
        host = host[1:host.index("]")]
    elif host.count(":") == 1:
        host = host.split(":")[0]
    if not host:
        return False
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        pass
    if host == "localhost" or "." not in host or host.endswith(_HOME_SUFFIXES):
        return True
    from . import settings
    from urllib.parse import urlparse
    allowed = {h.strip().lower() for h in os.environ.get("AMETONE_ALLOWED_HOSTS", "").split(",") if h.strip()}
    pub = urlparse(settings.get_text("public_url") or "").hostname
    return host in allowed or (pub is not None and host == pub.lower())


def _home_request(request) -> bool:
    """With sign-in off: the Host is a home name, and a page from elsewhere (Origin) is the app or a home place too."""
    if not _home_host(request.headers.get("host", "")):
        return False
    origin = request.headers.get("origin")
    if not origin or origin == "null":
        return True
    from urllib.parse import urlparse
    o = urlparse(origin)
    if o.scheme in ("capacitor", "ionic", "app"):  # the Android app's own page
        return True
    return _home_host(o.netloc)


def _session_user(request):
    """The signed-in account of a request: cookie, Bearer token, or a media key on media GETs."""
    from . import auth
    token = request.cookies.get("ametone_session") or ""
    authz = request.headers.get("authorization", "")
    if authz.lower().startswith("bearer "):
        token = authz[7:].strip()
    path, method = request.url.path, request.method
    user = auth.session_user(token=token) if token else None
    if not user and method in ("GET", "HEAD") and request.query_params.get("key") and _MEDIA_GET.match(path):
        user = auth.session_user(media_key=request.query_params["key"])
    return user


@app.middleware("http")
async def auth_gate(request, call_next):
    from . import auth
    request.state.user = None
    if _LAUNCH_TOKEN:
        return await call_next(request)
    path, method = request.url.path, request.method
    if auth.setup_pending():
        # A fresh server (owner, 2026-12-08): only its first-start setup until an admin exists or running without
        # accounts is chosen (AMETONE_AUTH=off, or "Continue without accounts" with the setup code). The page answers
        # under any name, so the owner sees why; /auth/setup and /auth/open check the network and the code themselves.
        if _page_file(path) or path in ("/config", "/auth/status", "/auth/setup", "/auth/open") or method == "OPTIONS":
            return await call_next(request)
        from fastapi.responses import JSONResponse
        return JSONResponse({"detail": "Set up this server first: create the admin account.", "setup": True}, status_code=403)
    user = _session_user(request)
    request.state.user = user
    if not auth.enabled():
        # Sign-in off: anyone who reaches the server may use it, so it must not be reachable through another site:
        # only under a home-style name (never a rebound public name) and only for pages of such places or the app.
        if not path.startswith("/share/") and not _home_request(request):  # guests' pages: scoped by their token
            from fastapi.responses import JSONResponse
            return JSONResponse({"detail": "Sign-in is off, so this server answers only on its home addresses. Turn sign-in on, "
                                           "or add this name to AMETONE_ALLOWED_HOSTS."}, status_code=403)
        return await call_next(request)
    if method == "OPTIONS":
        return await call_next(request)
    from fastapi.responses import JSONResponse
    public = (path in ("/", "/sw.js", "/config") or path.lstrip("/") in _ROOT_UI_FILES
              or path.startswith(_PUBLIC_PREFIXES))
    if not user and not public:
        return JSONResponse({"detail": "Sign in to use this server."}, status_code=401)
    if user:
        role = need(method, path)
        if not auth.at_least(user, role):
            return _not_your_role(role)
    from . import accounts  # whose playlists, Favorites, stats... (accounts.py)
    mark = accounts.set_current(user["id"] if user else None)
    try:
        return await call_next(request)
    finally:
        accounts.reset(mark)


# The music folder is away (folder.py): nothing changes the library until it is back, what plays from elsewhere goes on.
# Away already at the start there is nothing to answer with: 504, which the apps take as a server that is not there and
# go on with what they remember.
@app.middleware("http")
async def folder_away(request, call_next):
    if BROWSER_DOWNLOAD_MODE:
        return await call_next(request)
    from fastapi.responses import JSONResponse
    path, method = request.url.path, request.method
    if _folder.at_start:
        if _page_file(path) or method == "OPTIONS":
            return await call_next(request)
        return JSONResponse({"detail": _folder.SAYS, "away": True}, status_code=504)
    if method not in ("GET", "HEAD", "OPTIONS") and not path.startswith("/playback/") and path != "/library/look" and _folder.away():
        return JSONResponse({"detail": _folder.SAYS, "away": True}, status_code=503)
    return await call_next(request)


# Upload limits (uploads.py): a file larger than Largest Upload, or one that would leave a drive under 2 GB free, is
# refused before its body is read; a piece of an upload in pieces is at most 64 MB.
_UPLOAD_PATHS = ("/upload", "/library/import", "/library/upload")


@app.middleware("http")
async def upload_limits(request, call_next):
    path, method = request.url.path, request.method
    if method in ("POST", "PUT") and (path in _UPLOAD_PATHS or path.startswith("/uploads/")):
        from fastapi.responses import JSONResponse
        from . import uploads
        try:
            n = int(request.headers.get("content-length") or -1)
        except ValueError:
            n = -1
        if n < 0:
            return JSONResponse({"detail": "Send the upload with its length."}, status_code=411)
        try:
            if path.startswith("/uploads/"):
                if n > uploads.PIECE_MAX:
                    return JSONResponse({"detail": "A piece is at most 64 MB."}, status_code=413)
            else:
                uploads.check_size(n)
        except uploads.UploadError as e:
            return JSONResponse({"detail": str(e)}, status_code=e.status)
    return await call_next(request)


# Remote-library mode (remote.py): library routes go to the owner; the offline copy answers the hot-tier routes.
# Added last, so it runs first.
@app.middleware("http")
async def remote_library(request, call_next):
    if not remote_mode():
        return await call_next(request)
    path, method = request.url.path, request.method
    from fastapi.responses import JSONResponse
    if not _LAUNCH_TOKEN and method != "OPTIONS" and not _page_file(path) and not path.startswith("/share/"):
        from . import client_only
        if not client_only.from_own_page(request):
            return JSONResponse(client_only.config()) if path == "/config" else JSONResponse({"detail": client_only.SAYS, "client": True}, status_code=403)
    if remote.proxied(path):
        # This runs before the sign-in gate, and the owner trusts this backend's stored sign-in: only someone this
        # backend would let in gets through (its window in the desktop app; else a session here, or with sign-in
        # off this machine or its network, never through a tunnel or proxy).
        if not _LAUNCH_TOKEN:
            from . import auth, throttle
            if auth.setup_pending():
                return JSONResponse({"detail": "Set up this server first: create the admin account.", "setup": True}, status_code=403)
            if auth.enabled():
                user = _session_user(request)
                if not user:
                    return JSONResponse({"detail": "Sign in to use this server."}, status_code=401)
                if not auth.at_least(user, need(method, path)):  # the role here counts, whoever this server is there
                    return _not_your_role(need(method, path))
            elif not throttle.is_local(request):
                return JSONResponse({"detail": "This server passes its library on only to this machine and its network."}, status_code=403)
        return await remote.forward(request)
    if path == "/remote/probe" and method == "POST":  # e.g. the desktop shell on a network change, or Check Now
        await run_in_threadpool(remote.probe)
        await run_in_threadpool(remote.check_all)
        return JSONResponse(remote.status())
    return await call_next(request)


# Desktop app (desktop/main.js): the backend listens on 127.0.0.1 and only answers its own window, which carries the
# per-launch token as a cookie, so other local programs can't drive it (guest share pages excepted). Unset (server,
# Docker): no check.
# Added after remote_library, so it runs before it.
@app.middleware("http")
async def launch_token(request, call_next):
    # Shared lists' guest pages (/share/<token>/...) are open to anyone with the link, as on a server: each answers
    # only for its own unexpired token. The app icons it shows are public too.
    path = request.url.path
    if _LAUNCH_TOKEN and not path.startswith("/share/") and not (request.method == "GET" and path.startswith("/icon-") and path.endswith(".png")):
        given = (request.cookies.get("ametone_launch") or request.headers.get("x-ametone-token") or "")
        if not secrets.compare_digest(given, _LAUNCH_TOKEN):
            from fastapi.responses import JSONResponse
            return JSONResponse({"detail": "Forbidden"}, status_code=403)
    return await call_next(request)


# CORS: pages at another address (the Android app, the web client) may call the API. Added last, so it is the outermost
# layer and the refusals of the ones above (sign-in, roles, upload limits) carry its headers too: without them such a
# page cannot read a refusal and takes it for a server that does not answer (2026-12-12). It opens nothing: those layers
# still refuse the request itself.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    # Pages at another address (the Android app, the web client) read these: the offline engine's chunked downloads
    # need the total size and which quality was served; the away layer needs the offline mark.
    expose_headers=["Content-Range", "Content-Length", "ETag", "X-Ametone-Quality", "X-Ametone-Offline"],
)


# Routes, one module per area (routes/). The order is the old single file's.
from .routes import ui, download, library, preview, shared, system, playlists, facets, plugins as plugin_routes, auth as auth_routes, share as share_routes  # noqa: E402
from .routes import stats as stats_routes  # noqa: E402
from .routes import uploads as upload_routes  # noqa: E402
from .routes import waiting as waiting_routes  # noqa: E402

for _r in (ui, download, library, preview, shared, stats_routes, system, playlists, facets, plugin_routes, auth_routes, share_routes, upload_routes, waiting_routes):
    app.include_router(_r.router)
