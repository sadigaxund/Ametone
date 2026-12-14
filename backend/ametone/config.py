"""Configuration read at import: logging, the folders (library, archive, cache), the index DB, the startup banner."""
import argparse
import logging
import os
from typing import Optional
import tempfile
import threading
from . import __version__, folder, writeback, pins, taken, accounts, auth, shares, covers, envelope, fx_presets, plugins, remote, settings, sources
from .database import AudioMetadataDB


# Match uvicorn's log line style AND colors so app + server logs are uniform
# (e.g. a green "INFO:     Library index: ...").
logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO").upper())


try:
    from uvicorn.logging import DefaultFormatter
    for _h in logging.getLogger().handlers:
        _h.setFormatter(DefaultFormatter("%(levelprefix)s %(message)s"))
except Exception:
    for _h in logging.getLogger().handlers:
        _h.setFormatter(logging.Formatter("%(levelname)s:     %(message)s"))


log = logging.getLogger("ametone")


class _NoRequestLines(logging.Filter):
    """One line per request is 95% of a log and says nothing at INFO: only LOG_LEVEL=DEBUG keeps them."""
    def filter(self, record):
        return logging.getLogger().getEffectiveLevel() <= logging.DEBUG


logging.getLogger("uvicorn.access").addFilter(_NoRequestLines())


def _file_log():
    """AMETONE_LOG_FILE: also log to that file, rotated at AMETONE_LOG_MAX_MB (10) keeping AMETONE_LOG_KEEP (3) old ones."""
    path = os.getenv("AMETONE_LOG_FILE")
    if not path:
        return
    from logging.handlers import RotatingFileHandler
    try:
        mb = float(os.getenv("AMETONE_LOG_MAX_MB") or 10)
        keep = int(os.getenv("AMETONE_LOG_KEEP") or 3)
        h = RotatingFileHandler(path, maxBytes=int(mb * 1024 * 1024), backupCount=max(keep, 0), encoding="utf-8")
    except (OSError, ValueError):
        return
    h.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    logging.getLogger().addHandler(h)
    server = logging.getLogger("uvicorn")
    if not server.propagate:  # started by the uvicorn command: its lines do not reach the root logger
        server.addHandler(h)


_file_log()

# Pictures from outside (covers in imported files, uploaded images): a few KB can declare a huge image and allocate
# gigabytes when decoded. Over this many pixels Pillow refuses it (its default only warns up to twice its limit).
try:
    from PIL import Image as _Image
    _Image.MAX_IMAGE_PIXELS = 40_000_000  # e.g. 6300 x 6300; covers are made at most ~1000 px
    import warnings as _w
    _w.simplefilter("error", _Image.DecompressionBombWarning)
except ImportError:
    pass


class _QuietPolling(logging.Filter):
    """Drop uvicorn access lines for the UI's polling endpoints; failed (>= 400) requests are still logged."""
    _PATHS = ("/progress/", "/cache-status")

    def filter(self, record: logging.LogRecord) -> bool:
        args = record.args
        # uvicorn access args: (client, method, full_path, http_version, status_code)
        if isinstance(args, tuple) and len(args) >= 5:
            path, status = str(args[2]), args[4]
            if path.startswith(self._PATHS) and isinstance(status, int) and status < 400:
                return False
        return True


logging.getLogger("uvicorn.access").addFilter(_QuietPolling())


AMETONE_BANNER = r"""
 █████╗ ███╗   ███╗███████╗████████╗ ██████╗ ███╗   ██╗███████╗
██╔══██╗████╗ ████║██╔════╝╚══██╔══╝██╔═══██╗████╗  ██║██╔════╝
███████║██╔████╔██║█████╗     ██║   ██║   ██║██╔██╗ ██║█████╗
██╔══██║██║╚██╔╝██║██╔══╝     ██║   ██║   ██║██║╚██╗██║██╔══╝
██║  ██║██║ ╚═╝ ██║███████╗   ██║   ╚██████╔╝██║ ╚████║███████╗
╚═╝  ╚═╝╚═╝     ╚═╝╚══════╝   ╚═╝    ╚═════╝ ╚═╝  ╚═══╝╚══════╝
"""


def print_startup_banner(*, mode, save_dir, originals_dir, cache_root, host_url, warning=None):
    """One-time startup banner: ASCII logo + a colorized config summary."""
    import sys
    if sys.stdout.isatty():
        MAG, DIM, CYAN, WHITE, RST = (
            "\033[38;5;117m", "\033[2m", "\033[36m", "\033[97m", "\033[0m")
    else:
        MAG = DIM = CYAN = WHITE = RST = ""
    rows = [
        ("Version", __version__),
        ("Mode", mode),
        ("Save dir", save_dir or "— (temporary, streamed to browser)"),
        ("Archive", originals_dir or "—"),
        ("Cache + DB", cache_root),
        ("Listening", host_url),
    ]
    label_w = max(len(l) for l, _ in rows)
    # Widths computed on plain text (ANSI codes are zero-width on screen).
    plain = [f"  {l.ljust(label_w)}   {v}" for l, v in rows]
    inner = max(len(p) for p in plain) + 2
    bar = "─" * inner

    print(f"{MAG}{AMETONE_BANNER}{RST}")
    print(f"{DIM}┌{bar}┐{RST}")
    for (label, value), p in zip(rows, plain):
        pad = " " * (inner - len(p))
        print(f"{DIM}│{RST}  {CYAN}{label.ljust(label_w)}{RST}   {WHITE}{value}{RST}{pad}{DIM}│{RST}")
    print(f"{DIM}└{bar}┘{RST}")
    if warning:
        log.warning(warning)


# The UI is the built React app in frontend/dist (npm run build in frontend/).
# The repo root is two levels above this package (backend/ametone/); AMETONE_UI_DIR overrides (packaged installs).
_REPO_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


UI_DIR = os.path.abspath(os.environ.get("AMETONE_UI_DIR") or os.path.join(_REPO_DIR, "frontend", "dist"))


DIST_DIR = UI_DIR
# SERVE_UI=0: an API-only server for the apps (desktop, Android); the web app is not served at "/". Share pages
# (/share/*) still work: they carry their own files.
SERVE_UI = os.environ.get("SERVE_UI", "1").strip().lower() not in ("0", "false", "no")


# Root-level files shipped in frontend/public (manifest, icons) when serving the built UI.
_ROOT_UI_FILES = ("manifest.json", "icon-192.png", "icon-512.png",
                  "icon-rounded-192.png", "icon-rounded-512.png")


def remote_mode() -> bool:
    return remote.enabled(has_library=not BROWSER_DOWNLOAD_MODE)


# Handle Configuration (CLI > ENV > DEFAULT)
#   --save-dir  : permanent library on (typically) HDD. Holds the MP3s plus a
#                 .ametone/ archive (originals + per-track metadata sidecars).
#   --cache-dir : working + index store on (typically) SSD. Holds the preview/
#                 download cache (work/) and the rebuildable metadata.db.
def get_config():
    parser = argparse.ArgumentParser(description="YT2MP3 Backend Server")
    parser.add_argument("--save-dir", type=str, help="Directory to save MP3 files")
    parser.add_argument("--cache-dir", type=str, help="Working cache + DB directory")
    args, unknown = parser.parse_known_args()

    save_dir = args.save_dir or os.getenv("SAVE_DIRECTORY")
    cache_dir = (args.cache_dir or os.getenv("CACHE_DIRECTORY")
                 or os.path.expanduser("~/.cache/ametone"))
    return save_dir, cache_dir


ENV_SAVE_DIR, ENV_CACHE_DIR = get_config()


# Cache root (SSD): working files under work/, DB at the root so cleanup_cache
# (which only scans work/) can never touch it.
CACHE_ROOT = os.path.abspath(os.path.expanduser(ENV_CACHE_DIR))


CACHE_DIR = os.path.join(CACHE_ROOT, "work")


DB_PATH = os.path.join(CACHE_ROOT, "metadata.db")


os.makedirs(CACHE_DIR, exist_ok=True)


# SSD hot tier: copies of the most-listened tracks live under the cache root
# so playback rarely touches the HDD save dir. Budget: hot_cache_bytes() (env, Settings page, default).
HOT_DIR = os.path.join(CACHE_ROOT, "hot")


os.makedirs(HOT_DIR, exist_ok=True)


def ensure_cache_dirs():
    """Recreate cache dirs if something external (a shared-volume cleaner) removed them."""
    os.makedirs(CACHE_DIR, exist_ok=True)
    os.makedirs(HOT_DIR, exist_ok=True)


settings.init(CACHE_ROOT)


remote.init(CACHE_ROOT)
envelope.init(CACHE_ROOT)
covers.init(CACHE_ROOT)
covers.drop_per_track()  # once: the hashed copies replace them (2026-12-07)
plugins.init(CACHE_ROOT)  # before sources.load: puts the plugin folder on sys.path
sources.load()


_same_drive: Optional[bool] = None


def cache_on_library_drive() -> bool:
    """The cache folder is on the same drive (filesystem) as the library: hot copies would only duplicate files on
    one disk, so there are none (owner, 2026-12-07; Settings says why). Checked once per start."""
    global _same_drive
    if _same_drive is None:
        try:
            _same_drive = (not BROWSER_DOWNLOAD_MODE and DOWNLOAD_DIR is not None
                           and os.stat(CACHE_ROOT).st_dev == os.stat(DOWNLOAD_DIR).st_dev)
        except OSError:
            _same_drive = False
    return _same_drive


def hot_cache_bytes() -> int:
    """Hot copies' budget: HOT_CACHE_GB env > Settings page > 2 GB (read on every use); none when the cache shares
    the library's drive."""
    if cache_on_library_drive():
        return 0
    return int(settings.get_number("hot_cache_gb") * (1024 ** 3))


HOT_LOCK = threading.Lock()


db = AudioMetadataDB(DB_PATH)


# If no save directory configured, we'll stream downloads directly to browser
BROWSER_DOWNLOAD_MODE = ENV_SAVE_DIR is None


DOWNLOAD_DIR = None


ORIGINALS_DIR = None


META_DIR = None


PLAYLISTS_DIR = None


FACETS_DIR = None


_startup_warning = None


if not BROWSER_DOWNLOAD_MODE:
    # Expand user and resolve to absolute path for reliability
    DOWNLOAD_DIR = os.path.abspath(os.path.expanduser(ENV_SAVE_DIR))

    FOLDER_AWAY = folder.configure(DOWNLOAD_DIR, CACHE_ROOT)  # a drive that is not there (yet): nothing is made in its place
    try:
        if not FOLDER_AWAY:
            os.makedirs(DOWNLOAD_DIR, exist_ok=True)
    except Exception:
        # Fallback to a safe temp directory if provided path is unwritable (common in Docker)
        fallback = os.path.join(tempfile.gettempdir(), "yt2mp3_fallback")
        os.makedirs(fallback, exist_ok=True)
        _startup_warning = f"Could not use {ENV_SAVE_DIR}; falling back to {fallback}"
        DOWNLOAD_DIR = fallback

    # Archive lives with the library (HDD): originals for reprocessing +
    # per-track JSON sidecars that can rebuild the DB if it's lost.
    LIB_DATA_DIR = os.path.join(DOWNLOAD_DIR, ".ametone")
    ORIGINALS_DIR = os.path.join(LIB_DATA_DIR, "originals")
    META_DIR = os.path.join(LIB_DATA_DIR, "meta")
    PLAYLISTS_DIR = os.path.join(LIB_DATA_DIR, "playlists")
    FACETS_DIR = os.path.join(LIB_DATA_DIR, "facets")
    if not FOLDER_AWAY:
        for _d in (ORIGINALS_DIR, META_DIR, PLAYLISTS_DIR, FACETS_DIR):
            os.makedirs(_d, exist_ok=True)
        folder.configure(DOWNLOAD_DIR, CACHE_ROOT)  # the fallback folder, say
        folder.settle()


fx_presets.configure(None if BROWSER_DOWNLOAD_MODE else DOWNLOAD_DIR, CACHE_ROOT)
writeback.configure(None if BROWSER_DOWNLOAD_MODE else DOWNLOAD_DIR, CACHE_ROOT)
auth.configure(None if BROWSER_DOWNLOAD_MODE else DOWNLOAD_DIR, CACHE_ROOT)
shares.configure(None if BROWSER_DOWNLOAD_MODE else DOWNLOAD_DIR)
pins.configure(None if BROWSER_DOWNLOAD_MODE else DOWNLOAD_DIR)
taken.configure(None if BROWSER_DOWNLOAD_MODE else DOWNLOAD_DIR)
accounts.configure(None if BROWSER_DOWNLOAD_MODE else DOWNLOAD_DIR, CACHE_ROOT)


print_startup_banner(
    mode=("Demo (made-up library, history rebuilt each start)" if os.environ.get("AMETONE_DEMO") else "Server Save")
    if not BROWSER_DOWNLOAD_MODE else "Browser Download (temporary)",
    save_dir=DOWNLOAD_DIR,
    originals_dir=ORIGINALS_DIR,
    cache_root=CACHE_ROOT,
    host_url="http://localhost:8000",
    warning=_startup_warning,
)


if BROWSER_DOWNLOAD_MODE:
    log.info("No save directory set. Use --save-dir or SAVE_DIRECTORY to keep files + build a library.")


def plain_paths(text: str) -> str:
    """Error messages name the server's folders by role, not by path: where the library and cache live is the
    server's business, and ffmpeg and plugin errors quote whole paths (shown to every signed-in account)."""
    import tempfile
    for path, name in ((DOWNLOAD_DIR, "<library>"), (CACHE_ROOT, "<cache>"), (tempfile.gettempdir(), "<temp>")):
        if path and len(path) > 1:
            text = text.replace(path.rstrip("/"), name)
    return text
