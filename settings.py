"""Runtime settings: environment variable > settings file > default.

The settings file is `<cache root>/settings.json`, written by the Settings page. A setting whose environment
variable is set (Docker, compose) is locked: the page shows it read-only with the variable's name. Values are read
on every use, so a change applies without a restart.
"""
import json
import os
import threading
from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class Spec:
    env: str
    default: float
    min: float
    max: float
    label: str
    help: str
    unit: str = "GB"


SPECS: dict[str, Spec] = {
    "hot_cache_gb": Spec(
        env="HOT_CACHE_GB", default=2.0, min=0.0, max=1000.0, label="Hot tier budget",
        help="Space for copies of your most-listened tracks on the cache disk. 0 turns the hot tier off.",
    ),
    "preview_cache_gb": Spec(
        env="PREVIEW_CACHE_GB", default=2.0, min=0.5, max=1000.0, label="Preview cache size",
        help="Space for rendered preview chunks; the oldest are removed beyond it.",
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


def _env(spec: Spec) -> Optional[float]:
    raw = os.environ.get(spec.env, "").strip()
    if not raw:
        return None
    try:
        return float(raw)
    except ValueError:
        return None  # an unparsable env value is ignored, as before


def get(key: str) -> float:
    spec = SPECS[key]
    env = _env(spec)
    if env is not None:
        return env
    value = _file().get(key)
    if isinstance(value, (int, float)) and spec.min <= value <= spec.max:
        return float(value)
    return spec.default


def describe() -> list[dict]:
    """Every setting with its value, where the value comes from, and whether the page may change it."""
    stored = _file()
    out = []
    for key, spec in SPECS.items():
        env = _env(spec)
        source = "env" if env is not None else "file" if key in stored else "default"
        out.append({
            "key": key, "value": get(key), "source": source, "locked": env is not None, "env": spec.env,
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
        if value is not None and (not isinstance(value, (int, float)) or isinstance(value, bool)
                                  or not spec.min <= value <= spec.max):
            raise SettingError(f"{spec.label} must be between {spec.min:g} and {spec.max:g} {spec.unit}")
    if not _path:
        raise SettingError("Settings are not available yet")
    with _lock:
        data = _file()
        for key, value in changes.items():
            if value is None:
                data.pop(key, None)
            else:
                data[key] = float(value)
        tmp = _path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        os.replace(tmp, _path)
    return describe()
