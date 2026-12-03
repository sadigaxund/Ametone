"""Loudness envelope of a track, for the fog that breathes with the music (docs/background-design.md).

20 values a second, 0-100, relative to the track's own loud parts. Computed once per track version and kept on the
cache SSD as `<cache>/envelopes/<track_id>__<hash of updated_at>.json`; read from the Compact or hot copy when there
is one, so the music disk stays asleep.
"""
import hashlib
import json
import os
import shutil
import subprocess
import threading
from typing import Optional

HZ = 20
_RATE = 4000  # decoded rate: enough for loudness, cheap to read
_dir: Optional[str] = None
_lock = threading.Lock()


def init(cache_root: str) -> None:
    global _dir
    _dir = os.path.join(cache_root, "envelopes")


def _path(track_id: str, updated_at: Optional[str]) -> str:
    stamp = hashlib.sha1((updated_at or "").encode()).hexdigest()[:10]
    return os.path.join(_dir or "", f"{track_id}__{stamp}.json")


def _measure(source: str) -> list:
    """RMS of every 50 ms at 4 kHz mono, measured inside ffmpeg (a Python loop over the samples would hold the GIL
    and stall the whole server for most of a second), scaled so the loud parts (95th percentile) sit at 90."""
    graph = (f"pan=mono|c0=0.5*c0+0.5*c1,aresample={_RATE},asetnsamples=n={_RATE // HZ}:p=0,"
             "astats=metadata=1:reset=1:measure_overall=RMS_level:measure_perchannel=none,"
             "ametadata=mode=print:key=lavfi.astats.Overall.RMS_level:file=-")
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", source, "-af", graph, "-f", "null", "-"],
                         capture_output=True, text=True, timeout=120, check=True).stdout
    db = []
    for line in out.splitlines():
        if line.startswith("lavfi.astats.Overall.RMS_level="):
            v = line.split("=", 1)[1]
            db.append(-120.0 if v in ("-inf", "nan") else float(v))
    if not db:
        return []
    loud = sorted(db)[int(len(db) * 0.95)]
    # 30 dB below the loud parts maps to 0, the loud parts to 90; peaks above them up to 100.
    return [max(0, min(100, round(90 + (d - loud) * 3))) for d in db]


def measure_db(source: str, rate: int = 48000) -> list:
    """Full-band RMS in dBFS of every 50 ms (mono), unscaled: the effects preview compares it with the same measure
    taken from the rendered mix in the browser (features/download/preview/bars.ts), so both must be full band."""
    graph = (f"pan=mono|c0=0.5*c0+0.5*c1,aresample={rate},asetnsamples=n={rate // HZ}:p=0,"
             "astats=metadata=1:reset=1:measure_overall=RMS_level:measure_perchannel=none,"
             "ametadata=mode=print:key=lavfi.astats.Overall.RMS_level:file=-")
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", source, "-af", graph, "-f", "null", "-"],
                         capture_output=True, text=True, timeout=300, check=True).stdout
    vals = []
    for line in out.splitlines():
        if line.startswith("lavfi.astats.Overall.RMS_level="):
            v = line.split("=", 1)[1]
            vals.append(-120.0 if v in ("-inf", "nan") else round(max(-120.0, float(v)), 1))
    return vals


def get(track_id: str, updated_at: Optional[str], sources: list) -> Optional[dict]:
    """The envelope, from the cache or measured now from the first source that exists. None without ffmpeg."""
    if not _dir or not track_id or not shutil.which("ffmpeg"):
        return None
    path = _path(track_id, updated_at)
    try:
        with open(path) as fh:
            return json.load(fh)
    except (OSError, ValueError):
        pass
    source = next((s for s in sources if s and os.path.exists(s)), None)
    if not source:
        return None
    with _lock:  # one at a time: a burst of skips must not start a burst of decoders
        try:
            data = {"hz": HZ, "v": _measure(source)}
        except (subprocess.SubprocessError, OSError):
            return None
        os.makedirs(_dir, exist_ok=True)
        tmp = path + ".tmp"
        with open(tmp, "w") as fh:
            json.dump(data, fh, separators=(",", ":"))
        os.replace(tmp, path)
        # Older versions of this track are stale now.
        prefix = track_id + "__"
        for name in os.listdir(_dir):
            if name.startswith(prefix) and os.path.join(_dir, name) != path:
                try:
                    os.remove(os.path.join(_dir, name))
                except OSError:
                    pass
    return data
