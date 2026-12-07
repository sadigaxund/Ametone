"""Runtime settings: environment variable > settings file > default.

The settings file is `<cache root>/settings.json`, written by the Settings page. A setting whose environment
variable is set (Docker, compose) is locked: the page shows it read-only with the variable's name. Values are read
on every use, so a change applies without a restart.
"""
import json
import os
import threading
from dataclasses import dataclass
from typing import Optional, Union

Value = Union[float, str]


@dataclass(frozen=True)
class Spec:
    env: str
    default: Value
    label: str
    help: str
    min: float = 0.0
    max: float = 0.0
    unit: str = "GB"
    # "number" (min..max), "text", or "secret" (text that is never sent back: describe() only says whether it is set)
    kind: str = "number"


SPECS: dict[str, Spec] = {
    "hot_cache_gb": Spec(
        env="HOT_CACHE_GB", default=2.0, min=0.0, max=1000.0, label="Hot Tier Budget",
        help="Space for copies of your most-listened tracks on the cache disk. 0 turns the hot tier off.",
    ),
    "upload_max_gb": Spec(
        env="UPLOAD_MAX_GB", default=4.0, min=0.1, max=1000.0, label="Largest Upload",
        help="The largest file this server takes in one upload (imports, phone tracks).",
    ),
    "preview_cache_gb": Spec(
        env="PREVIEW_CACHE_GB", default=2.0, min=0.5, max=1000.0, label="Preview Cache Size",
        help="Space for rendered preview chunks; the oldest are removed beyond it.",
    ),
    "public_url": Spec(
        env="PUBLIC_URL", default="", kind="text", unit="", label="Public Address",
        help="The address people outside your home use to reach this server (e.g. https://music.example.com). "
             "Share links always use it, whichever address you opened Ametone at.",
    ),
    "tag_separator": Spec(
        env="TAG_SEPARATOR", default=";", kind="text", unit="", label="Tag Separator",
        help="Between the values of a field with several (artists, genres, custom tags) where a file holds them as one "
             "text. Most players split on \";\".",
    ),
    "library_write_delay": Spec(
        env="LIBRARY_WRITE_DELAY", default=15.0, min=0.0, max=1440.0, unit="min", label="Library Write Delay",
        help="Small edits (titles, plays, playlists) wait on the cache disk up to this long and reach the music disk "
             "together, or sooner when it is awake anyway. 0 writes each one at once.",
    ),
    "library_write_batch": Spec(
        env="LIBRARY_WRITE_BATCH", default=50.0, min=1.0, max=10000.0, unit="changes", label="Library Write Batch",
        help="Write the waiting edits as soon as this many have collected.",
    ),
    # Remote-library mode (docs/desktop-and-storage.md): a backend without a music folder of its own uses the
    # library of another Ametone server. Only read when this backend has no save directory.
    "remote_urls": Spec(
        env="REMOTE_URLS", default="", kind="text", unit="", label="Library Server",
        help="Addresses of the Ametone server that owns the library, tried in order, separated by commas.",
    ),
    "remote_access_id": Spec(
        env="REMOTE_ACCESS_ID", default="", kind="text", unit="", label="Access Client ID",
        help="Cloudflare Access service token ID for every address (environment setups); the Settings page stores one per address.",
    ),
    "remote_access_secret": Spec(
        env="REMOTE_ACCESS_SECRET", default="", kind="secret", unit="", label="Access Client Secret",
        help="Cloudflare Access service token secret, sent with every request to the server.",
    ),
}

_path: Optional[str] = None
_lock = threading.Lock()


def init(cache_root: str) -> None:
    global _path
    _path = os.path.join(cache_root, "settings.json")


def _file() -> dict:
    if not _path:
        return {}
    try:
        with open(_path, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _env(spec: Spec) -> Optional[Value]:
    raw = os.environ.get(spec.env, "").strip()
    if not raw:
        return None
    if spec.kind != "number":
        return raw
    try:
        return float(raw)
    except ValueError:
        return None  # an unparsable env value is ignored, as before


def _valid(spec: Spec, value) -> bool:
    if spec.kind != "number":
        return isinstance(value, str) and len(value) <= 2000
    return isinstance(value, (int, float)) and not isinstance(value, bool) and spec.min <= value <= spec.max


def get(key: str) -> Value:
    spec = SPECS[key]
    env = _env(spec)
    if env is not None:
        return env
    value = _file().get(key)
    if _valid(spec, value):
        return value.strip() if isinstance(value, str) else float(value)
    return spec.default


def locked(key: str) -> bool:
    """Set by its environment variable (the page cannot change it)."""
    return _env(SPECS[key]) is not None


def get_number(key: str) -> float:
    return float(get(key))


def get_text(key: str) -> str:
    return str(get(key))


def tag_separator() -> str:
    """The library's tag separator (docs/plan.md 17.8): never empty, at most 5 characters."""
    v = str(_env(SPECS["tag_separator"]) or _file().get("tag_separator") or "")[:5]
    return v if v.strip() or v == " " else ";"


def describe() -> list[dict]:
    """Every setting with its value, where the value comes from, and whether the page may change it."""
    stored = _file()
    out = []
    for key, spec in SPECS.items():
        env = _env(spec)
        source = "env" if env is not None else "file" if key in stored else "default"
        value = get(key)
        if spec.kind == "secret":
            value = bool(value)  # whether it is set; the secret itself never leaves the backend
        out.append({
            "key": key, "value": value, "kind": spec.kind, "source": source, "locked": env is not None, "env": spec.env,
            "default": spec.default, "min": spec.min, "max": spec.max, "unit": spec.unit,
            "label": spec.label, "help": spec.help,
        })
    return out


class SettingError(ValueError):
    pass


def update(changes: dict) -> list[dict]:
    """Validate and store changes (all or none). `None` as a value resets that setting to its default."""
    for key, value in changes.items():
        spec = SPECS.get(key)
        if spec is None:
            raise SettingError(f"Unknown setting: {key}")
        if _env(spec) is not None:
            raise SettingError(f"{spec.label} is set by the {spec.env} environment variable")
        if value is not None and not _valid(spec, value):
            if spec.kind != "number":
                raise SettingError(f"{spec.label} must be text")
            raise SettingError(f"{spec.label} must be between {spec.min:g} and {spec.max:g} {spec.unit}")
    if not _path:
        raise SettingError("Settings are not available yet")
    with _lock:
        data = _file()
        for key, value in changes.items():
            if value is None:
                data.pop(key, None)
            else:
                data[key] = value.strip() if isinstance(value, str) else float(value)
        tmp = _path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        os.chmod(tmp, 0o600)  # may hold secrets (settings of kind "secret")
        os.replace(tmp, _path)
    return describe()
