"""Music analysis of a track, for the backdrops that move with the music (docs/plan.md 15.8).

Per track version, once: nine bands (40 Hz to 12 kHz, log-spaced) 30 times a second in dB, the hit times of kicks /
lows, snares / mids and hats / highs, the tempo and the first beat, and a 48-point spectrum for Bars and True Shape.
The page turns the levels into motion itself (each band between its running floor and peak). The same analysis runs
in the page for files on a phone (frontend `features/backdrop/analyse.ts`); keep the two in step.

Kept on the cache SSD as `<cache>/envelopes/<track_id>__<hash of version>.json`; read from the Compact or hot copy
when there is one, so the music disk stays asleep. `measure_db` (the effects preview's loudness) lives here too.
"""
import base64
import hashlib
import json
import math
import os
import shutil
import subprocess
import threading
from typing import Optional

import numpy as np

HZ = 20  # the effects preview's loudness curve (measure_db)
FPS = 30  # levels and spectrum
VERSION = 2
_SR = 24000  # decoded rate: the top band ends at 12 kHz
_N = 2048  # FFT size (11.7 Hz per bin: the lowest band still spans a few bins)
_HOP = 560  # 42.9 frames a second for hits and tempo
NB = 9
EDGES = [40 * (12000 / 40) ** (i / NB) for i in range(NB + 1)]
SPEC = 48
SPEC_EDGES = [40 * (12000 / 40) ** (i / SPEC) for i in range(SPEC + 1)]
GROUPS = {"low": (0, 1), "mid": (3, 4, 5), "high": (6, 7, 8)}
MIN_GAP = {"low": 0.16, "mid": 0.16, "high": 0.09}  # seconds between two hits of one group
_dir: Optional[str] = None
_lock = threading.Lock()


def init(cache_root: str) -> None:
    global _dir
    _dir = os.path.join(cache_root, "envelopes")


def _path(track_id: str, updated_at: Optional[str]) -> str:
    stamp = hashlib.sha1((updated_at or "").encode()).hexdigest()[:10]
    return os.path.join(_dir or "", f"{track_id}__{stamp}.json")


def _decode(source: str) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", source, "-ac", "1", "-ar", str(_SR), "-f", "f32le", "-"],
                         capture_output=True, timeout=300, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def _bins(edges: list) -> list:
    hz = _SR / _N
    return [max(1, int(e / hz)) for e in edges]


def _q(db: np.ndarray) -> str:
    """dB (0 = the loudest band moment of the track) in half-dB steps, 0..255 (200 = 0 dB), base64."""
    return base64.b64encode(np.clip(np.round(db * 2 + 200), 0, 255).astype(np.uint8).tobytes()).decode()


def analyse(mono: np.ndarray) -> dict:
    """The analysis of decoded mono audio at 24 kHz (see the module docstring)."""
    frames = max(0, (len(mono) - _N) // _HOP)
    win = np.hanning(_N).astype(np.float32)
    lo, slo = _bins(EDGES), _bins(SPEC_EDGES)
    band = np.zeros((frames, NB), np.float64)
    spec = np.zeros((frames, SPEC), np.float64)
    for a in range(0, frames, 1024):  # in blocks: a whole track at once would need a few hundred MB
        idx = np.arange(a, min(frames, a + 1024))[:, None] * _HOP + np.arange(_N)[None, :]
        p = np.abs(np.fft.rfft(mono[idx] * win, axis=1)) ** 2
        c = np.concatenate([np.zeros((len(p), 1)), np.cumsum(p, axis=1)], axis=1)
        for b in range(NB):
            band[a:a + len(p), b] = (c[:, max(lo[b + 1], lo[b] + 1)] - c[:, lo[b]]) / max(1, lo[b + 1] - lo[b])
        for b in range(SPEC):
            hi = max(slo[b + 1], slo[b] + 1)
            spec[a:a + len(p), b] = (c[:, hi] - c[:, slo[b]]) / (hi - slo[b])
    fps = _SR / _HOP
    # Hits per group: log spectral flux over an adaptive threshold (its mean over +-0.4 s, x2.1, +0.08), a local
    # peak, and a minimum gap. The flux of all groups together is the onset curve for the tempo.
    hits, onset = {}, np.zeros(frames)
    w = round(0.4 * fps)
    for g, bs in GROUPS.items():
        lg = np.log1p(1000 * band[:, bs].sum(axis=1))
        fl = np.maximum(0, np.diff(lg, prepend=lg[:1]))
        onset += fl
        mean = np.convolve(fl, np.ones(2 * w + 1) / (2 * w + 1), mode="same")
        thr = mean * 2.1 + 0.08
        out, last = [], -1e9
        for f in range(1, frames - 1):
            if fl[f] > thr[f] and fl[f] >= fl[f - 1] and fl[f] >= fl[f + 1] and (f - last) / fps >= MIN_GAP[g]:
                out.append(round((f * _HOP + _N / 2) / _SR, 3))
                last = f
        hits[g] = out
    bpm, phase = _tempo(onset, fps)
    # Levels and spectrum on a 30 fps grid, in dB under the track's loudest band moment.
    n30 = int(frames / fps * FPS)
    at = np.clip(np.arange(n30) / FPS * fps, 0, max(0, frames - 1))
    def grid(m: np.ndarray) -> np.ndarray:
        db = 10 * np.log10(m + 1e-12)
        out = np.stack([np.interp(at, np.arange(frames), db[:, i]) for i in range(m.shape[1])], axis=1) if frames else np.zeros((0, m.shape[1]))
        return out - (out.max() if out.size else 0)
    return {"v": VERSION, "fps": FPS, "bands": NB, "levels": _q(grid(band)), "spec_n": SPEC, "spec": _q(grid(spec)),
            "hits": hits, "bpm": bpm, "phase": phase}


def _tempo(onset: np.ndarray, fps: float) -> tuple:
    """Tempo by autocorrelation of the onset curve, weighted towards 115 BPM; the beat phase that hits most onsets."""
    if len(onset) < fps * 4:
        return 0.0, 0.0
    lags = range(round(60 / 180 * fps), round(60 / 70 * fps) + 1)
    score = []
    for L in lags:
        s = float(np.dot(onset[:-L], onset[L:]))
        bpm = 60 * fps / L
        score.append(s * math.exp(-0.5 * (math.log2(bpm / 115) / 0.6) ** 2))
    i = int(np.argmax(score))
    L = float(lags[i])
    if 0 < i < len(score) - 1:  # parabolic refinement between whole lags
        a, b, c = score[i - 1], score[i], score[i + 1]
        d = a - 2 * b + c
        if d < 0:
            L += 0.5 * (a - c) / d
    best, phase = -1.0, 0.0
    for o in range(int(L)):
        pos = np.round(np.arange(o, len(onset) - 1, L)).astype(int)
        s = float(onset[pos].sum())
        if s > best:
            best, phase = s, o / fps
    return round(60 * fps / L, 2), round(phase + _N / 2 / _SR, 3)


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


def get(track_id: str, updated_at: Optional[str], sources: list, spectrum: bool = False) -> Optional[dict]:
    """The analysis, from the cache or made now from the first source that exists. None without ffmpeg. The spectrum
    (the larger part) only when asked for."""
    if not _dir or not track_id or not shutil.which("ffmpeg"):
        return None
    path = _path(track_id, updated_at)
    data = None
    try:
        with open(path) as fh:
            data = json.load(fh)
        if data.get("v") != VERSION:
            data = None  # the older 3-band envelope: made again
    except (OSError, ValueError):
        data = None
    if data is None:
        source = next((s for s in sources if s and os.path.exists(s)), None)
        if not source:
            return None
        with _lock:  # one at a time: a burst of skips must not start a burst of decoders
            try:
                data = analyse(_decode(source))
            except (subprocess.SubprocessError, OSError, ValueError):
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
    return data if spectrum else {k: v for k, v in data.items() if k != "spec"}
