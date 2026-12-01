"""
Lazy, chunked preview mixes (AGENTS.md "Preview playback rules").

A mix (source + fx_chain.Fx) is never rendered whole. The player asks for 2 s segments; the
server renders the 10 s chunk that holds a segment (with 5 s of pre-roll, so stateful filters
sound the same as in a continuous render), keeps it on disk, and prefetches the next chunk.
Segments are sample-exact slices, so a chunk finishing is not an event for the player.

Mix time m and song time p: p = m * fx.eff. Chunk c holds mix samples [c*C, (c+1)*C).
"""
from __future__ import annotations

import heapq
import io
import itertools
import json
import logging
import math
import os
import re
import shutil
import subprocess
import threading
import time
import wave
from concurrent.futures import ThreadPoolExecutor
from typing import Callable, Dict, Optional, Tuple

import numpy as np

from .fx_chain import SR, Fx, ensure_impulses, graph, inputs_for, sofa_path

log = logging.getLogger("youtify")

CHUNK_S, PRE_S, SEG_S = 10, 5.0, 2
C, P, SEG = CHUNK_S * SR, int(PRE_S * SR), SEG_S * SR
SEGS_PER_CHUNK = C // SEG
OV = int(0.05 * SR)          # extra samples a Rubber Band chunk renders past its end, for the join blend
BLEND = int(0.02 * SR)       # Rubber Band chunk joins blend over this long
WORKERS = 2
_ROOT: Optional[str] = None
_IR: Optional[dict] = None


def init(cache_root: str):
    """Call once at startup: chunk store under <cache_root>/preview."""
    global _ROOT, _IR
    _ROOT = os.path.join(cache_root, "preview")
    os.makedirs(_ROOT, exist_ok=True)
    _IR = ensure_impulses(os.path.join(_ROOT, "ir"))
    for _ in range(WORKERS):
        threading.Thread(target=_worker, daemon=True, name="preview-chunk").start()


def impulses() -> Optional[dict]:
    return _IR


def export_gain(input_path: str, fx: Fx) -> Optional[float]:
    """The loudness gain an export of `input_path` with `fx` gets: the same measurement the preview used."""
    if not fx.normalize or fx.original:
        return None
    import hashlib
    sid = "x" + hashlib.md5(os.path.abspath(input_path).encode()).hexdigest()[:12]
    src, samples = source_file(sid, input_path)
    return loudness_gain(src, samples, fx, f"{sid}_{fx.key_hash()}")


def capabilities() -> dict:
    return {"headphone_3d": sofa_path() is not None}


# --------------------------------------------------------------------------- sources

_src_lock = threading.Lock()
_src_locks: Dict[str, threading.Lock] = {}


def source_file(video_id: str, cached_path: str) -> Tuple[str, int]:
    """The source decoded once to 48 kHz stereo PCM (sample-exact seeking). Returns (path, samples)."""
    path = os.path.join(_ROOT, f"src_{video_id}.wav")
    with _src_lock:
        lock = _src_locks.setdefault(video_id, threading.Lock())
    with lock:
        if not os.path.exists(path):
            tmp = path + ".tmp.wav"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", cached_path, "-map", "a:0",
                            "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", tmp], check=True)
            os.replace(tmp, path)
        _touch(path)
        with wave.open(path, "rb") as w:
            return path, w.getnframes()


# --------------------------------------------------------------------------- latency

_rb_latency: Dict[Tuple[float, float], int] = {}
_rb_lock = threading.Lock()


def _click_track() -> np.ndarray:
    n = 12 * SR
    x = np.zeros((n, 2), np.float32)
    t = np.arange(int(0.004 * SR)) / SR
    burst = (0.8 * np.sin(2 * np.pi * 1000 * t) * np.hanning(len(t))).astype(np.float32)
    for k in range(1, 24):
        i = int(k * 0.5 * SR)
        x[i:i + len(t), :] = burst[:, None]
    return x


def _onsets(y: np.ndarray) -> np.ndarray:
    e = np.abs(y).sum(1)
    thr = e.max() * 0.3
    out, i = [], 0
    while i < len(e):
        if e[i] > thr:
            out.append(i)
            i += int(0.25 * SR)
        else:
            i += 1
    return np.array(out)


def _rb_file() -> str:
    return os.path.join(_ROOT, "rubberband_latency.json")


def rubberband_latency(tempo: float, key: float) -> int:
    """Output delay (samples, may be negative) of Rubber Band at these settings, measured on a click track."""
    k = (round(tempo, 4), round(key, 3))
    with _rb_lock:
        if not _rb_latency:
            try:
                with open(_rb_file()) as fh:
                    _rb_latency.update({tuple(json.loads(a)): b for a, b in json.load(fh).items()})
            except (OSError, ValueError):
                pass
        if k in _rb_latency:
            return _rb_latency[k]
    x = _click_track()
    flt = f"rubberband=tempo={tempo:.4f}:pitch={2 ** (key / 12):.6f}"
    y = _ffmpeg_pcm(["-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "pipe:0", "-af", flt], x.tobytes())
    ref, got = _onsets(x) / tempo, _onsets(y)
    m = min(len(ref), len(got))
    lat = int(round(float(np.median(got[:m] - ref[:m])))) if m else 0
    with _rb_lock:
        _rb_latency[k] = lat
        try:
            with open(_rb_file() + ".tmp", "w") as fh:
                json.dump({json.dumps(list(a)): b for a, b in _rb_latency.items()}, fh)
            os.replace(_rb_file() + ".tmp", _rb_file())
        except OSError:
            pass
    return lat


def latency(fx: Fx) -> int:
    """Samples by which the processed mix lags the dry mix; compensated when trimming chunks and exports."""
    if fx.original:
        return 0
    lat = 0.0
    if fx.denoise:
        lat += 1200 / fx.eff                       # afftdn frame delay, in source samples
    if fx.uses_rubberband:
        lat += rubberband_latency(fx.tempo, fx.key) / fx.speed
    if fx.hp3d and sofa_path():
        lat += 54                                  # HRIR onset + resample, measured
    return int(round(lat))


def _ffmpeg_pcm(args: list, stdin: Optional[bytes] = None) -> np.ndarray:
    cmd = ["ffmpeg", "-loglevel", "error", *args, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"]
    r = subprocess.run(cmd, input=stdin, capture_output=True)
    if r.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {r.stderr.decode(errors='replace')[-400:]}")
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2)


# --------------------------------------------------------------------------- rendering

def _render(src: str, fx: Fx, m0: int, n: int, gain: Optional[float]) -> np.ndarray:
    """Mix samples [m0, m0+n), aligned to the dry mix, with as much pre-roll as exists."""
    eff, lat = fx.eff, latency(fx)
    pre = min(P, m0)
    s0 = max(0.0, (m0 - pre) / SR * eff)
    pre = m0 - int(round(s0 / eff * SR))            # pre-roll actually rendered (mix samples)
    start = pre + lat                               # first wanted sample in the raw output
    need = max(0, start) + n
    g = graph(fx, t0=s0 / eff, gain_db=gain, ir=_IR, sofa=sofa_path())
    y = _ffmpeg_pcm(["-ss", f"{s0:.9f}", "-t", f"{need / SR * eff + 1.0:.6f}", "-i", src,
                     *inputs_for(fx, _IR), "-filter_complex", g, "-map", "[out]"])
    if start < 0:                                   # the effect runs early: the mix starts with silence
        y = np.concatenate([np.zeros((-start, 2), np.float32), y])
        start = 0
    out = y[start:start + n]
    if len(out) < n:
        out = np.concatenate([out, np.zeros((n - len(out), 2), np.float32)])
    return out


_gain_cache: Dict[str, Optional[float]] = {}


def loudness_gain(src: str, total_src: int, fx: Fx, key: str) -> Optional[float]:
    """Fixed gain (dB) that brings this mix to its loudness target, measured on 3 x 8 s spread over it."""
    if not fx.normalize or fx.original:
        return None
    if key in _gain_cache:
        return _gain_cache[key]
    mix_total = int(total_src / fx.eff)
    if mix_total <= 30 * SR:
        parts = [_render(src, fx, 0, mix_total, None)]
    else:
        with ThreadPoolExecutor(3) as ex:                 # three short renders side by side
            parts = list(ex.map(lambda f: _render(src, fx, int(mix_total * f) - 4 * SR, 8 * SR, None), (0.2, 0.5, 0.8)))
    pcm = np.concatenate(parts).astype(np.float32)
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "pipe:0",
                        "-af", "ebur128=framelog=quiet", "-f", "null", "-"], input=pcm.tobytes(), capture_output=True)
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr.decode(errors="replace"))
    integrated = float(m[-1]) if m else -70.0
    gain = 0.0 if integrated <= -69 else max(-20.0, min(20.0, fx.normalize_i - integrated))
    _gain_cache[key] = gain
    return gain


# --------------------------------------------------------------------------- mixes and chunk files

class Mix:
    def __init__(self, video_id: str, cached_path: str, fx: Fx):
        self.video_id, self.cached_path, self.fx = video_id, cached_path, fx
        self.key = f"{video_id}_{fx.key_hash()}"
        self.dir = os.path.join(_ROOT, self.key)

    def prepare(self):
        self.src, self.src_samples = source_file(self.video_id, self.cached_path)
        self.samples = int(self.src_samples / self.fx.eff)
        self.chunks = max(1, math.ceil(self.samples / C))

    def chunk_path(self, c: int) -> str:
        return os.path.join(self.dir, f"c{c:05d}.pcm")

    def has(self, c: int) -> bool:
        return os.path.exists(self.chunk_path(c))

    def render_chunk(self, c: int):
        if self.has(c):
            return
        os.makedirs(self.dir, exist_ok=True)
        gain = loudness_gain(self.src, self.src_samples, self.fx, self.key)
        m0 = c * C
        n = min(C + (OV if self.fx.uses_rubberband else 0), self.samples - m0)
        t = time.monotonic()
        pcm = _render(self.src, self.fx, m0, n, gain)
        data = (np.clip(pcm, -1, 1) * 32767).astype("<i2").tobytes()
        tmp = self.chunk_path(c) + ".tmp"
        with open(tmp, "wb") as fh:
            fh.write(data)
        os.replace(tmp, self.chunk_path(c))
        log.info("preview %s: chunk %d/%d in %.2f s", self.key, c + 1, self.chunks, time.monotonic() - t)
        _prune()

    def read(self, c: int) -> np.ndarray:
        path = self.chunk_path(c)
        _touch(path)
        return np.fromfile(path, dtype="<i2").reshape(-1, 2).astype(np.float32) / 32767

    def segment(self, i: int, fade_in: float, fade_out: float, start_song: float, end_song: Optional[float]) -> np.ndarray:
        c, j = divmod(i, SEGS_PER_CHUNK)
        cur = self.read(c)
        a = j * SEG
        out = cur[a:min(a + SEG, C, len(cur))].copy()
        if self.fx.uses_rubberband and j == 0 and c > 0 and self.has(c - 1):
            prev = self.read(c - 1)
            tail = prev[C:C + BLEND]
            k = min(len(tail), len(out))
            if k:
                r = np.linspace(0, 1, k, dtype=np.float32)[:, None]
                out[:k] = tail[:k] * (1 - r) + out[:k] * r
        if fade_in or fade_out:
            m = (i * SEG + np.arange(len(out))) / SR          # mix seconds of each sample
            env = np.ones(len(out), np.float32)
            s_mix = start_song / self.fx.eff
            if fade_in:
                env *= np.clip((m - s_mix) / fade_in, 0, 1)
            if fade_out and end_song is not None:
                env *= np.clip((end_song / self.fx.eff - m) / fade_out, 0, 1)
            out *= env[:, None]
        return out


# --------------------------------------------------------------------------- scheduler

_q: list = []
_q_lock = threading.Condition()
_seq = itertools.count()
_pending: Dict[Tuple[str, int], threading.Event] = {}
_errors: Dict[Tuple[str, int], str] = {}
_focus: Dict[str, str] = {}              # video_id -> audible mix key


def focus(mix: Mix):
    """This mix is the one being heard: queued prefetches of the video's other mixes are dropped."""
    with _q_lock:
        _focus[mix.video_id] = mix.key
        keep = []
        for item in _q:
            pri, _, m, c = item
            if pri > 0 and m.video_id == mix.video_id and m.key != mix.key:
                ev = _pending.pop((m.key, c), None)
                if ev:
                    ev.set()
                continue
            keep.append(item)
        _q[:] = keep
        heapq.heapify(_q)


def request(mix: Mix, c: int, priority: int) -> threading.Event:
    """Queue chunk c (0 = audible, 1 = prefetch). Returns an event set when it exists or failed."""
    k = (mix.key, c)
    with _q_lock:
        ev = _pending.get(k)
        if priority == 0 and ev is None:
            from . import stats
            stats.note_preview(mix.has(c))
        if mix.has(c):
            e = threading.Event()
            e.set()
            return e
        if ev is None:
            ev = threading.Event()
            _pending[k] = ev
            heapq.heappush(_q, (priority, next(_seq), mix, c))
            _q_lock.notify()
        elif priority == 0:               # promote a queued prefetch
            for idx, item in enumerate(_q):
                if item[2].key == mix.key and item[3] == c and item[0] > 0:
                    _q[idx] = (0, item[1], item[2], c)
                    heapq.heapify(_q)
                    break
        return ev


def _worker():
    while True:
        with _q_lock:
            while not _q:
                _q_lock.wait()
            _, _, mix, c = heapq.heappop(_q)
        k = (mix.key, c)
        try:
            mix.render_chunk(c)
            _errors.pop(k, None)
        except Exception as e:            # noqa: BLE001 - reported to the waiting request
            log.warning("preview %s chunk %d failed: %s", mix.key, c, e)
            _errors[k] = str(e)
        with _q_lock:
            ev = _pending.pop(k, None)
        if ev:
            ev.set()


def error_for(mix: Mix, c: int) -> Optional[str]:
    return _errors.get((mix.key, c))


# --------------------------------------------------------------------------- cache size

_prune_lock = threading.Lock()
_last_prune = 0.0


def _touch(path: str):
    try:
        os.utime(path, None)
    except OSError:
        pass


def cache_cap() -> int:
    """Preview cache size: PREVIEW_CACHE_GB env > Settings page > 2 GB."""
    from . import settings
    return int(settings.get_number("preview_cache_gb") * 1024 ** 3)


def usage() -> int:
    """Bytes of rendered chunks and decoded sources on disk (Settings shows it against cache_cap)."""
    total = 0
    if not _ROOT:
        return 0
    for dp, _, names in os.walk(_ROOT):
        if os.path.basename(dp) == "ir":
            continue
        for nm in names:
            if nm.endswith(".pcm") or (nm.startswith("src_") and nm.endswith(".wav")):
                try:
                    total += os.path.getsize(os.path.join(dp, nm))
                except OSError:
                    pass
    return total


def prune_now() -> None:
    """Apply a changed cache size at once (the regular prune runs after renders)."""
    if _ROOT:
        _prune(force=True)


def _prune(force: bool = False):
    """Drop least recently used chunk and source files until the store is under its cap."""
    global _last_prune
    if not _prune_lock.acquire(blocking=False):
        return
    try:
        if not force and time.monotonic() - _last_prune < 5:
            return
        _last_prune = time.monotonic()
        files = []
        for dp, _, names in os.walk(_ROOT):
            if os.path.basename(dp) == "ir":
                continue
            for nm in names:
                if nm.endswith(".pcm") or (nm.startswith("src_") and nm.endswith(".wav")):
                    p = os.path.join(dp, nm)
                    try:
                        st = os.stat(p)
                    except OSError:
                        continue
                    files.append((st.st_mtime, st.st_size, p))
        total, cap = sum(f[1] for f in files), cache_cap()
        recent = time.time() - 120             # never drop what was used in the last two minutes
        for mtime, size, p in sorted(files):
            if total <= cap:
                break
            if mtime > recent:
                continue
            try:
                os.remove(p)
                total -= size
            except OSError:
                pass
        for d in os.listdir(_ROOT):
            dp = os.path.join(_ROOT, d)
            if os.path.isdir(dp) and d != "ir" and not os.listdir(dp):
                shutil.rmtree(dp, ignore_errors=True)
    finally:
        _prune_lock.release()


def clear(video_id: Optional[str] = None, *, keep: Optional[str] = None) -> int:
    """Delete stored chunks (and decoded sources) for one video, or everything; with keep=, everything except that video."""
    n = 0
    for d in os.listdir(_ROOT):
        dp = os.path.join(_ROOT, d)
        if d == "ir":
            continue
        if video_id and not (d.startswith(f"{video_id}_") or d == f"src_{video_id}.wav"):
            continue
        if keep and (d.startswith(f"{keep}_") or d == f"src_{keep}.wav"):
            continue
        if os.path.isdir(dp):
            shutil.rmtree(dp, ignore_errors=True)
            n += 1
        elif d.startswith("src_"):
            try:
                os.remove(dp)
                n += 1
            except OSError:
                pass
    return n


def encode(pcm: np.ndarray, fmt: str = "flac") -> bytes:
    """A segment as a self-contained file the browser decodes (FLAC, or WAV)."""
    raw = (np.clip(pcm, -1, 1) * 32767).astype("<i2").tobytes()
    if fmt == "wav":
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(raw)
        return buf.getvalue()
    r = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "pipe:0",
                        "-c:a", "flac", "-compression_level", "0", "-f", "flac", "-"], input=raw, capture_output=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.decode(errors="replace")[-300:])
    return r.stdout
