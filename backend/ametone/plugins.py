"""Installing source plugins (Settings › Plugins, `AMETONE_PLUGINS`; docs/next-round-design.md, "Plugins").

Plugins live in `<cache root>/plugins/site`, a folder added to the end of sys.path (the server's own packages win).
Every change (add, update, remove) builds a complete new folder `plugins/next` with pip and swaps it in at the next
start: pip replacing a package the running server has imported (yt-dlp loads its parts lazily) could leave it half
old, half new. The one exception: while no plugin is loaded at all, a finished build is swapped in and loaded at once.
"Restart Now" re-runs the server process in place.

`AMETONE_PLUGINS` (space-separated) lists plugins to have; they are installed at start when missing. A short name
from KNOWN, a pip requirement (`name @ url`), a Git/zip address or a package name all work.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from typing import Optional

KNOWN = {
    "ametone-ytdlp": "ametone-ytdlp @ https://github.com/sadigaxund/ametone-ytdlp/archive/refs/heads/main.zip",
}

_root = ""
_lock = threading.Lock()
job: dict = {"state": "idle", "message": "", "at": 0.0}  # the running/last pip build, for Settings › Plugins
restart_needed = False


def _paths():
    return os.path.join(_root, "site"), os.path.join(_root, "next"), os.path.join(_root, "state.json")


def init(cache_root: str) -> None:
    """At process start: swap in a finished build, then put the plugin folder on sys.path."""
    global _root
    _root = os.path.join(cache_root, "plugins")
    site, nxt, _ = _paths()
    if os.path.exists(os.path.join(nxt, ".complete")):
        shutil.rmtree(site, ignore_errors=True)
        os.replace(nxt, site)
    if site not in sys.path:
        sys.path.append(site)


def state() -> dict:
    try:
        with open(_paths()[2]) as fh:
            st = json.load(fh)
    except (OSError, ValueError):
        st = {}
    st.setdefault("specs", {})
    st.setdefault("disabled", [])
    st.setdefault("update_on_start", True)
    return st


def save_state(st: dict) -> None:
    os.makedirs(_root, exist_ok=True)
    tmp = _paths()[2] + ".tmp"
    with open(tmp, "w") as fh:
        json.dump(st, fh, indent=2)
    os.replace(tmp, _paths()[2])


def parse(text: str) -> tuple:
    """(package name, pip requirement) for what a user typed."""
    t = text.strip()
    if t in KNOWN:
        return t, KNOWN[t]
    m = re.match(r"^([A-Za-z0-9._-]+)\s*@\s*(\S+)$", t)
    if m:
        return m.group(1), t
    if re.match(r"^(https?|git\+\w+)://", t):
        base = t.rstrip("/").split("/")
        name = base[-1]
        if name.endswith(".zip") and "archive" in base:  # github.com/<owner>/<repo>/archive/refs/heads/x.zip
            name = base[base.index("archive") - 1]
        name = re.sub(r"\.git$|\.zip$|@.*$", "", name)
        if t.startswith("https://github.com/") and "archive" not in base:  # a repo page: take its main branch as zip
            t = f"https://github.com/{base[3]}/{base[4]}/archive/refs/heads/main.zip"
        return name, f"{name} @ {t}"
    if re.match(r"^[A-Za-z0-9._-]+$", t):
        return t, t
    raise ValueError("Enter a package name, a Git address or a zip address.")


def env_specs() -> dict:
    out = {}
    for item in (os.environ.get("AMETONE_PLUGINS") or "").split():
        try:
            name, spec = parse(item)
            out[name] = spec
        except ValueError:
            pass
    return out


def installed() -> list:
    """Packages in the plugin folder that register a source: [{package, version}]."""
    from importlib.metadata import distributions
    out = []
    for d in distributions(path=[_paths()[0]]):
        if any(ep.group == "ametone.sources" for ep in d.entry_points):
            out.append({"package": d.metadata["Name"], "version": d.version})
    return out


def _norm(n: str) -> str:
    return re.sub(r"[-_.]+", "-", n).lower()


def _build(specs: list, quiet: bool = False) -> None:
    """pip install every spec into plugins/next (complete, or nothing). `quiet`: an update at start, used from the
    next start without asking for a restart."""
    global restart_needed
    site, nxt, _ = _paths()
    tmp = nxt + ".tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp, exist_ok=True)
    if specs:
        cmd = [sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "--no-input",
               "--upgrade", "--target", tmp, *specs]
        # pip's own download cache in the cache folder: the server's user may have no home folder (Docker PUID).
        env = {**os.environ, "PIP_CACHE_DIR": os.path.join(_root, "pip-cache")}
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=900, env=env)
        if p.returncode != 0:
            shutil.rmtree(tmp, ignore_errors=True)
            lines = [ln for ln in (p.stderr or p.stdout or "").strip().splitlines() if ln.strip()]
            raise RuntimeError(lines[-1] if lines else "pip failed")
    open(os.path.join(tmp, ".complete"), "w").close()
    shutil.rmtree(nxt, ignore_errors=True)
    os.replace(tmp, nxt)
    from . import sources
    if not sources.all_sources() and not sources.problems():
        # Nothing loaded yet: nothing can be half replaced, so use it now.
        shutil.rmtree(site, ignore_errors=True)
        os.replace(nxt, site)
        import importlib
        importlib.invalidate_caches()
        sources.load()
    elif not quiet:
        restart_needed = True


def _run(what: str, specs: list, quiet: bool = False) -> bool:
    with _lock:
        if job["state"] == "running":
            return False
        job.update(state="running", message=what, at=time.time())

    def go():
        from .config import log
        try:
            _build(specs, quiet)
            job.update(state="done", message=f"{what}: done." + (" Restart to use it." if restart_needed else ""), at=time.time())
            log.info("Plugins: %s done.", what)
        except Exception as e:
            job.update(state="error", message=f"{what} failed: {e}", at=time.time())
            log.warning("Plugins: %s failed: %s", what, e)
    threading.Thread(target=go, daemon=True).start()
    return True


def _all_specs(st: dict) -> list:
    return list({**st["specs"], **env_specs()}.values())


def add(text: str) -> bool:
    name, spec = parse(text)
    st = state()
    st["specs"][name] = spec
    save_state(st)
    return _run(f"Installing {name}", _all_specs(st))


def remove(name: str) -> bool:
    st = state()
    key = next((k for k in st["specs"] if _norm(k) == _norm(name)), None)
    if key is None:
        raise ValueError(f"{name} was not added here" + (" (it comes from AMETONE_PLUGINS)." if _norm(name) in map(_norm, env_specs()) else "."))
    st["specs"].pop(key)
    save_state(st)
    return _run(f"Removing {name}", _all_specs(st))


def update() -> bool:
    return _run("Updating plugins", _all_specs(state()))


def set_enabled(source_id: str, on: bool) -> None:
    st = state()
    off = set(st["disabled"])
    (off.discard if on else off.add)(source_id)
    st["disabled"] = sorted(off)
    save_state(st)


def set_update_on_start(on: bool) -> None:
    st = state()
    st["update_on_start"] = bool(on)
    save_state(st)


def startup() -> None:
    """At server start: install missing plugins (AMETONE_PLUGINS or added before), else update them if asked."""
    st = state()
    specs = {**st["specs"], **env_specs()}
    if not specs:
        return
    have = {_norm(p["package"]) for p in installed()}
    missing = [n for n in specs if _norm(n) not in have]
    if missing:
        _run("Installing " + ", ".join(missing), list(specs.values()))
    elif st["update_on_start"] and not os.environ.get("AMETONE_NO_PLUGIN_UPDATE"):
        _run("Updating plugins (used from the next start)", list(specs.values()), quiet=True)


def restart(delay: float = 0.5) -> None:
    """Re-run this server process in place (same command line, same environment) a moment from now."""
    def go():
        time.sleep(delay)
        from . import writeback
        writeback.flush()
        os.execv(sys.executable, list(getattr(sys, "orig_argv", None) or [sys.executable, *sys.argv]))
    threading.Thread(target=go, daemon=True).start()


def status() -> dict:
    from . import sources
    st = state()
    env = {_norm(n) for n in env_specs()}
    added = {_norm(n) for n in st["specs"]}
    pkgs = {}
    for s in sources.all_sources():
        p = pkgs.setdefault(_norm(s._ametone_pkg), {"package": s._ametone_pkg, "version": s._ametone_ver, "sources": []})
        p["sources"].append({"id": s.id, "name": getattr(s, "name", s.id), "enabled": s.id not in st["disabled"]})
    for p in installed():  # in the folder but not loaded yet (installed since the start)
        pkgs.setdefault(_norm(p["package"]), {**p, "sources": []})
    for n, p in pkgs.items():
        p["managed"] = "env" if n in env else "added" if n in added else "server"
    for n in (added | env) - set(pkgs):
        name = next((k for k in {**st["specs"], **env_specs()} if _norm(k) == n), n)
        pkgs[n] = {"package": name, "version": "", "sources": [], "managed": "env" if n in env else "added"}
    return {
        "api": sources.API,
        "plugins": sorted(pkgs.values(), key=lambda p: p["package"].lower()),
        "problems": sources.problems(),
        "update_on_start": st["update_on_start"],
        "job": dict(job),
        "restart_needed": restart_needed,
        "known": sorted(KNOWN),
    }
