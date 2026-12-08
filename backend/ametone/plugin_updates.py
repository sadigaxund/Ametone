"""Newest releases of the installed plugins (Settings › Plugins, docs/plan.md §21: like app updates).

Checked at start and again when older than CHECK_EVERY_S; never installed by itself: Update in Settings pins the plugin
to the release it shows. Where a plugin came from decides where to look:
  - a GitHub address (`name @ https://github.com/<owner>/<repo>/...`): the repo's latest release, else its highest
    version tag; updating installs that tag's zip;
  - a package name (PyPI): the project's newest version; updating pins `name==<version>`;
  - anything else (other Git hosts, other zip links): not checked.

These two read-only lookups (api.github.com, pypi.org) are the core's only web requests besides pip itself: plain
JSON, no redirects followed, answers capped at MAX_BYTES. `AMETONE_NO_PLUGIN_UPDATE` (or the older
`YTDLP_AUTO_UPDATE=0`) turns the check off, for a server without internet.
"""
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request

CHECK_EVERY_S = 12 * 3600
MAX_BYTES = 2_000_000
TIMEOUT_S = 8

_lock = threading.Lock()
_found: dict = {}  # normalised name -> {latest, spec, url, error}
_checked = 0.0
_running = False

_GITHUB = re.compile(r"https://github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?(?:/|$)")
_PLAIN = re.compile(r"^([A-Za-z0-9._-]+)\s*(?:==\s*([A-Za-z0-9._+!-]+))?$")


def off() -> bool:
    return bool(os.environ.get("AMETONE_NO_PLUGIN_UPDATE")) or os.environ.get("YTDLP_AUTO_UPDATE", "").strip() == "0"


def version_key(v: str) -> tuple:
    """Order release names like 1.10.0 > 1.9.2 > 1.9.2rc1 (no packaging module in the image)."""
    v = v.strip().lstrip("vV")
    out = []
    for part in re.split(r"[.+-]", v):
        m = re.match(r"^(\d+)(.*)$", part)
        if m:
            # a pre-release suffix (rc1, b2) sorts before the plain number
            out.append((int(m.group(1)), 0 if m.group(2) else 1, m.group(2)))
        else:
            out.append((-1, 0, part))
    return tuple(out)


def newer(latest: str, have: str) -> bool:
    if not latest or not have:
        return False
    try:
        return version_key(latest) > version_key(have)
    except Exception:
        return False


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):  # noqa: D401 - a moved answer is not followed
        return None


_opener = urllib.request.build_opener(_NoRedirect)


def _get_json(url: str):
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "Ametone"})
    with _opener.open(req, timeout=TIMEOUT_S) as r:
        body = r.read(MAX_BYTES + 1)
    if len(body) > MAX_BYTES:
        raise ValueError("answer too large")
    return json.loads(body)


def _github(name: str, owner: str, repo: str, have: str) -> dict:
    base = f"https://api.github.com/repos/{owner}/{repo}"
    tag, url = "", ""
    try:
        rel = _get_json(f"{base}/releases/latest")
        tag, url = rel.get("tag_name") or "", rel.get("html_url") or ""
    except urllib.error.HTTPError as e:
        if e.code != 404:  # 404: the repo has tags but no published release
            raise
    if not tag:
        tags = [t.get("name", "") for t in _get_json(f"{base}/tags?per_page=100") if isinstance(t, dict)]
        tags = [t for t in tags if re.match(r"^[vV]?\d", t)]
        if not tags:
            return {}
        tag = max(tags, key=version_key)
        url = f"https://github.com/{owner}/{repo}/compare/v{have}...{tag}" if have else f"https://github.com/{owner}/{repo}/releases/tag/{tag}"
    if not re.match(r"^[A-Za-z0-9._-]+$", tag):
        return {}
    return {"latest": tag.lstrip("vV"), "url": url,
            "spec": f"{name} @ https://github.com/{owner}/{repo}/archive/refs/tags/{tag}.zip"}


def _pypi(name: str) -> dict:
    info = (_get_json(f"https://pypi.org/pypi/{name}/json") or {}).get("info") or {}
    ver = str(info.get("version") or "")
    if not re.match(r"^[A-Za-z0-9._+!-]+$", ver):
        return {}
    links = {str(k).lower(): str(v) for k, v in (info.get("project_urls") or {}).items() if str(v).startswith("https://")}
    url = next((links[k] for k in ("changelog", "changes", "release notes", "releases") if k in links), "") \
        or f"https://pypi.org/project/{name}/{ver}/"
    return {"latest": ver, "url": url, "spec": f"{name}=={ver}"}


def look_up(name: str, spec: str, have: str) -> dict:
    """The newest release for one plugin, or {} when its kind of address is not checked."""
    if "@" in spec:
        m = _GITHUB.search(spec.split("@", 1)[1].strip())
        return _github(name, m.group(1), m.group(2), have) if m else {}
    m = _PLAIN.match(spec.strip())
    return _pypi(m.group(1)) if m else {}


def check(specs: dict, have: dict) -> None:
    """Look up every plugin in `specs` ({name: spec}); `have` maps normalised names to installed versions."""
    global _checked, _running
    from .config import log
    with _lock:
        if _running:
            return
        _running = True
    try:
        found = {}
        for name, spec in specs.items():
            n = norm(name)
            try:
                found[n] = look_up(name, spec, have.get(n, ""))
            except Exception as e:  # no network, rate limit, a moved repo: the row just shows no update
                found[n] = {"error": str(e)[:200]}
                log.info("Plugins: update check for %s failed: %s", name, e)
        _found.clear()
        _found.update(found)
        _checked = time.time()
    finally:
        _running = False


def check_soon(specs: dict, have: dict, force: bool = False) -> None:
    """Check in the background when never checked, older than CHECK_EVERY_S, or forced."""
    if off() or _running or not specs or (not force and _checked and time.time() - _checked < CHECK_EVERY_S):
        return
    threading.Thread(target=check, args=(dict(specs), dict(have)), daemon=True).start()


def found(name: str) -> dict:
    return dict(_found.get(norm(name)) or {})


def checked_at() -> float:
    return _checked


def checking() -> bool:
    return _running


def norm(n: str) -> str:
    return re.sub(r"[-_.]+", "-", n).lower()
