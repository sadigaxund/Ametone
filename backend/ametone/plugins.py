"""Source plugins in <cache root>/plugins/site (end of sys.path). A change builds plugins/next with pip, swapped in at
the next start; specs are pinned, AMETONE_PLUGINS installs missing ones and a changed version, nothing updates by itself."""
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from typing import Optional

_root = ""
_lock = threading.Lock()
job: dict = {"state": "idle", "message": "", "at": 0.0, "package": ""}  # the running/last pip build, for Settings › Plugins
failures: dict = {}  # normalised name -> {package, kind ("not_found" | "failed"), message, log, at}: installs that did not work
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
    # A name starts with a letter or digit: "-..." would reach pip as one of its options.
    m = re.match(r"^([A-Za-z0-9][A-Za-z0-9._-]*)\s*@\s*(\S+)$", t)
    if m:
        return m.group(1), t
    if re.match(r"^(https?|git\+\w+)://", t):
        base = t.rstrip("/").split("/")
        name = base[-1]
        if name.endswith(".zip") and "archive" in base:  # github.com/<owner>/<repo>/archive/refs/heads/x.zip
            name = base[base.index("archive") - 1]
        name = re.sub(r"\.git$|\.zip$|@.*$", "", name)
        if t.startswith("https://github.com/") and "archive" not in base:
            # A repo page: its default branch as a zip (HEAD, whatever the branch is called).
            t = f"https://github.com/{base[3]}/{base[4].removesuffix('.git')}/archive/HEAD.zip"
        return name, f"{name} @ {t}"
    if re.match(r"^[A-Za-z0-9][A-Za-z0-9._-]*$", t):
        return t, t
    m = re.match(r"^([A-Za-z0-9][A-Za-z0-9._-]*)\s*==\s*([A-Za-z0-9._+!-]+)$", t)
    if m:
        return m.group(1), f"{m.group(1)}=={m.group(2)}"
    raise ValueError("Enter a package name, name==version, a Git address or a zip address.")


def env_specs() -> dict:
    out = {}
    for item in (os.environ.get("AMETONE_PLUGINS") or "").split():
        try:
            name, spec = parse(item)
            out[name] = spec
        except ValueError:
            pass
    return out


def _env(st: dict) -> dict:
    from . import plugin_env
    return plugin_env.effective(env_specs(), st)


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


def _lock_path() -> str:
    return os.path.join(_root, "lock.txt")


def _write_lock(target: str) -> None:
    """Every package of a good build as `name==version`, plugins excepted, so a later build moves no other plugin's
    dependencies; only an update re-resolves them."""
    import importlib.metadata as md
    pins = set()
    for d in md.distributions(path=[target]):
        name = d.metadata["Name"]
        if name and not any(ep.group == "ametone.sources" for ep in d.entry_points):
            pins.add(f"{_norm(name)}=={d.version}")
    tmp = _lock_path() + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write("".join(f"{p}\n" for p in sorted(pins)))
    os.replace(tmp, _lock_path())


def _pip(specs: list, target: str, lock: bool):
    cmd = [sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "--no-input",
           "--upgrade", "--target", target, *(["--constraint", _lock_path()] if lock else []), *specs]
    # pip's own download cache in the cache folder: the server's user may have no home folder (Docker PUID).
    env = {**os.environ, "PIP_CACHE_DIR": os.path.join(_root, "pip-cache")}
    return subprocess.run(cmd, capture_output=True, text=True, timeout=900, env=env)


def _build(specs: list, quiet: bool = False, fresh: bool = False) -> None:
    """pip install every spec into plugins/next, all or nothing. `quiet`: an update at start, used from the next start.
    Dependencies stay as in the last good build unless `fresh` (an update) or a plugin needs newer ones."""
    global restart_needed
    site, nxt, _ = _paths()
    tmp = nxt + ".tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp, exist_ok=True)
    if specs:
        lock = not fresh and os.path.isfile(_lock_path())
        p = _pip(specs, tmp, lock)
        if p.returncode != 0 and lock:
            # The pinned versions cannot serve what was asked (a new plugin needing a newer library): resolve afresh.
            from .config import log
            log.info("Plugins: the last build's versions do not fit, so resolving the dependencies again.")
            shutil.rmtree(tmp, ignore_errors=True)
            os.makedirs(tmp, exist_ok=True)
            p = _pip(specs, tmp, False)
        if p.returncode != 0:
            shutil.rmtree(tmp, ignore_errors=True)
            out = "\n".join(x for x in (p.stdout, p.stderr) if x).strip()
            lines = [ln for ln in out.splitlines() if ln.strip()]
            raise PipError(lines[-1] if lines else "pip failed", out[-20000:])
    _write_lock(tmp)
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


class PipError(RuntimeError):
    def __init__(self, message: str, log: str = ""):
        super().__init__(message)
        self.log = log


def _failed(names: list, e: Exception) -> None:
    """Remember why installing `names` did not work (shown on their rows until dismissed)."""
    log_text = getattr(e, "log", "") or str(e)
    missing = "No matching distribution" in log_text or "404" in log_text or "Could not find a version" in log_text
    for n in names:
        failures[_norm(n)] = {"package": n, "kind": "not_found" if missing else "failed",
                              "message": "The install did not work.", "log": log_text, "at": time.time()}


def dismiss(name: str) -> None:
    failures.pop(_norm(name), None)


def _run(what: str, specs: list, quiet: bool = False, package: str = "", on_ok=None, on_fail=None, fresh: bool = False) -> bool:
    with _lock:
        if job["state"] == "running":
            return False
        job.update(state="running", message=what, at=time.time(), package=package)

    def go():
        from .config import log
        try:
            _build(specs, quiet, fresh)
            cur = state()
            cur["env_built"] = env_specs()
            save_state(cur)
            if on_ok:
                on_ok()
            job.update(state="done", message="The plugin change is done." + (" Restart to use it." if restart_needed else ""), at=time.time())
            log.info("Plugins: %s done.", what)
        except Exception as e:
            if on_fail:
                on_fail(e)
            job.update(state="error", message="The plugin change failed. Details are on its row.", at=time.time())
            log.warning("Plugins: %s failed: %s", what, e)
    threading.Thread(target=go, daemon=True).start()
    return True


def _all_specs(st: dict) -> list:
    return list({**st["specs"], **_env(st)}.values())


def _built_version(name: str) -> str:
    """The version of `name` in the newest build (plugins/next, else the folder in use)."""
    from importlib.metadata import distributions
    site, nxt, _ = _paths()
    for folder in (nxt, site):
        for d in distributions(path=[folder]):
            if _norm(d.metadata["Name"] or "") == _norm(name):
                return d.version
    return ""


def _pinned(name: str, spec: str) -> str:
    """A plain package name pinned to what was installed (`name==1.2.0`); other specs unchanged."""
    if spec.strip() == name:
        ver = _built_version(name)
        if ver:
            return f"{name}=={ver}"
    return spec


def add(text: str) -> bool:
    """Install a plugin with the ones already had; it is remembered only when that worked, pinned (module docstring)."""
    from . import plugin_updates
    name, spec = parse(text)
    if spec.endswith("/archive/HEAD.zip") and not plugin_updates.off():
        try:  # a GitHub repo: its newest release rather than whatever its branch holds today
            spec = plugin_updates.look_up(name, spec, "").get("spec") or spec
        except Exception:
            pass
    st = state()
    specs = list({**st["specs"], **_env(st), name: spec}.values())

    def ok():
        cur = state()
        cur["specs"][name] = _pinned(name, spec)
        save_state(cur)
        failures.pop(_norm(name), None)
        _recheck()

    return _run(f"Installing {name}", specs, package=name, on_ok=ok, on_fail=lambda e: _failed([name], e))


def remove(name: str) -> bool:
    st = state()
    key = next((k for k in st["specs"] if _norm(k) == _norm(name)), None)
    if key is None:
        raise ValueError("That plugin comes from the server's settings." if _norm(name) in map(_norm, env_specs()) else "That plugin was not added here.")
    st["specs"].pop(key)
    save_state(st)
    failures.pop(_norm(name), None)
    return _run(f"Removing {name}", _all_specs(st))


def update(name: str) -> bool:
    """Install the newest release `plugin_updates` found for `name`: one added here, or one in AMETONE_PLUGINS without a version."""
    from . import plugin_env, plugin_updates
    st = state()
    key = next((k for k in st["specs"] if _norm(k) == _norm(name)), None)
    env = env_specs()
    env_key = next((k for k in env if _norm(k) == _norm(name)), None)
    new = plugin_updates.found(name).get("spec")
    if env_key is not None and plugin_env.fixed(env[env_key]):
        raise ValueError("That plugin's version is set in AMETONE_PLUGINS: change it there.")
    if key is None and env_key is None:
        raise ValueError("That plugin was not added here.")
    if not new:
        raise ValueError("No newer release of that plugin is known.")
    specs = list({**st["specs"], **_env(st), (env_key or key): new}.values())

    def ok():
        cur = state()
        if env_key is not None:
            plugin_env.pick(cur, env_key, env[env_key], new)
        else:
            cur["specs"][key] = new
        save_state(cur)
        _recheck()

    return _run(f"Updating {name}", specs, package=name, on_ok=ok, fresh=True)


def _have() -> dict:
    return {_norm(p["package"]): p["version"] for p in installed()}


def _recheck() -> None:
    from . import plugin_updates
    st = state()
    plugin_updates.check_soon({**st["specs"], **_env(st)}, _have(), force=True)


def set_enabled(source_id: str, on: bool) -> None:
    st = state()
    off = set(st["disabled"])
    (off.discard if on else off.add)(source_id)
    st["disabled"] = sorted(off)
    save_state(st)


# Plugins that come with Ametone, added once on the first start like an Add (removable for good; AMETONE_NO_DEFAULT_PLUGINS=1
# skips them). Pinned to a release commit, so what runs is what was reviewed.
DEFAULT_PLUGINS = {
    "ametone-archive": "ametone-archive @ https://github.com/sadigaxund/ametone-archive/archive/2083d61dedf3206a820bb3445042e0aad303036a.zip",  # 1.4.0
}
# Older pins of the same plugins, moved to the current one at start (a removed plugin stays removed).
_OLD_DEFAULT_SPECS = {"ametone-archive": (
    "ametone-archive @ https://github.com/sadigaxund/ametone-archive/archive/HEAD.zip",
    "ametone-archive @ https://github.com/sadigaxund/ametone-archive/archive/774fd860c0bc809cd4fed99f4ec0702fb1d2f52b.zip",  # 1.2.0
    "ametone-archive @ https://github.com/sadigaxund/ametone-archive/archive/974a7f2d9938e82de07981b90c51f2cc814e4aca.zip",  # 1.2.1
    "ametone-archive @ https://github.com/sadigaxund/ametone-archive/archive/0e67945680df8e32626e138ed5650c11f8b5926f.zip",  # 1.3.0
)}


def _seed_defaults() -> None:
    if os.environ.get("AMETONE_NO_DEFAULT_PLUGINS", "").strip().lower() in ("1", "true", "yes"):
        return
    st = state()
    moved = False
    for n, olds in _OLD_DEFAULT_SPECS.items():
        if st["specs"].get(n) in olds:
            st["specs"][n] = DEFAULT_PLUGINS[n]
            moved = True
    seeded = set(st.get("seeded", []))
    new = [n for n in DEFAULT_PLUGINS if n not in seeded]
    if not new:
        if moved:
            save_state(st)
        return
    for n in new:
        st["specs"].setdefault(n, DEFAULT_PLUGINS[n])
    st["seeded"] = sorted(seeded | set(new))
    save_state(st)


def startup() -> None:
    """At server start: install missing plugins (AMETONE_PLUGINS or added before), else update them if asked."""
    from . import plugin_env
    _seed_defaults()
    st = state()
    specs = {**st["specs"], **_env(st)}
    if not specs:
        return
    have = {_norm(p["package"]) for p in installed()}
    missing = [n for n in specs if _norm(n) not in have]
    if missing:
        def fail(e: Exception) -> None:
            _failed(missing, e)
            # A remembered name that does not exist (saved by older versions before the install worked) is forgotten;
            # names from AMETONE_PLUGINS stay, and so do names that failed for another reason (no network, say).
            if all(failures.get(_norm(n), {}).get("kind") == "not_found" for n in missing):
                cur = state()
                env = {_norm(n) for n in env_specs()}
                keep = env | {_norm(n) for n in DEFAULT_PLUGINS}  # a plugin that comes with Ametone is tried again next start
                cur["specs"] = {k: v for k, v in cur["specs"].items() if _norm(k) not in {_norm(n) for n in missing} or _norm(k) in keep}
                save_state(cur)
        _run("Installing " + ", ".join(missing), list(specs.values()), on_fail=fail)
    elif plugin_env.changed(env_specs(), st):
        # A version changed in AMETONE_PLUGINS: built now and used after one restart of its own.
        moved = plugin_env.changed(env_specs(), st)
        _run("Updating " + ", ".join(moved), list(specs.values()), package=moved[0], fresh=True,
             on_ok=lambda: restart(), on_fail=lambda e: _failed(moved, e))
    else:
        # Specs remembered before pinning (a bare package name) are pinned to what is installed, so the next build
        # does not move them; then the newest releases are looked up (shown in Settings, never installed here).
        pins = {k: _pinned(k, v) for k, v in st["specs"].items()}
        env = env_specs()
        for k, v in env.items():  # a bare name from AMETONE_PLUGINS keeps what is installed until Update
            if v.strip() == k and _env(st)[k] == v and _pinned(k, v) != v:
                plugin_env.pick(st, k, v, _pinned(k, v))
        if pins != st["specs"] or "env_built" not in st or st.get("env_picks") != state().get("env_picks"):
            st["specs"] = pins
            st.setdefault("env_built", env)
            save_state(st)
        from . import plugin_updates
        plugin_updates.check_soon(specs, _have())


def restart(delay: float = 0.5) -> None:
    """Re-run this server process in place (same command line, same environment) a moment from now."""
    def go():
        time.sleep(delay)
        from . import stats, writeback
        stats.flush()
        writeback.flush()
        os.execv(sys.executable, list(getattr(sys, "orig_argv", None) or [sys.executable, *sys.argv]))
    threading.Thread(target=go, daemon=True).start()


def status() -> dict:
    from . import sources, plugin_updates
    st = state()
    from . import plugin_env
    plugin_updates.check_soon({**st["specs"], **_env(st)}, _have())  # at most every CHECK_EVERY_S
    env = {_norm(n) for n in env_specs()}
    fixed = {_norm(n) for n, v in env_specs().items() if plugin_env.fixed(v)}
    added = {_norm(n) for n in st["specs"]}
    pkgs = {}
    for s in sources.all_sources():
        p = pkgs.setdefault(_norm(s._ametone_pkg), {"package": s._ametone_pkg, "version": s._ametone_ver, "sources": []})
        p["sources"].append({"id": s.id, "name": getattr(s, "name", s.id), "enabled": s.id not in st["disabled"]})
    for p in installed():  # in the folder but not loaded yet (installed since the start)
        pkgs.setdefault(_norm(p["package"]), {**p, "sources": []})
    for n, p in pkgs.items():
        p["managed"] = "env" if n in env else "added" if n in added else "server"
        if n in fixed:
            p["fixed"] = True
        up = plugin_updates.found(p["package"])
        if plugin_updates.newer(up.get("latest", ""), p["version"]):
            p["latest"], p["notes_url"] = up["latest"], up.get("url", "")
            p["can_update"] = p["managed"] in ("added", "env") and n not in fixed and bool(up.get("spec"))
        elif up.get("latest"):
            p["up_to_date"] = True
    for n in (added | env) - set(pkgs):
        name = next((k for k in {**st["specs"], **env_specs()} if _norm(k) == n), n)
        pkgs[n] = {"package": name, "version": "", "sources": [], "managed": "env" if n in env else "added"}
    return {
        "api": sources.API,
        "plugins": sorted(pkgs.values(), key=lambda p: p["package"].lower()),
        "problems": sources.problems(),
        "checked_at": plugin_updates.checked_at(),
        "check_off": plugin_updates.off(),
        "job": dict(job),
        "restart_needed": restart_needed,
        "failures": [{k: v for k, v in f.items() if k != "log"} for f in failures.values()],
    }


def failure_log(name: str) -> str:
    f = failures.get(_norm(name))
    if f:
        return f["log"]
    from . import sources
    for p in sources.problems():
        if _norm(p["package"]) == _norm(name):
            return p.get("log") or p["message"]
    return ""
