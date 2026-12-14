"""Audio processing: the effects chain, export, tags and covers, the source cache and originals.

Where audio comes from is not decided here: links and search belong to source plugins (sources.py)."""

import re
import os
import glob
import json
import shutil
from io import BytesIO
from typing import Optional
import threading
from weakref import WeakValueDictionary

try:
    from PIL import Image
    PIL_AVAILABLE = True
except ImportError:
    PIL_AVAILABLE = False


# Global lock manager for downloads to prevent race conditions
_download_locks = WeakValueDictionary()
_locks_lock = threading.Lock()

def _get_download_lock(video_id: str):
    with _locks_lock:
        if video_id not in _download_locks:
            # We use a standard Lock, but store it in a WeakValueDictionary.
            # However, Lock objects aren't weak-referenceable by default in some python versions or hard to manage.
            # Simpler approach: Use a specific object that holds the lock.
            # Or just use a standard dictionary and accept it grows (IDs are small).
            # Let's use a standard dict for robustness in this simple app.
            pass
            
# Retrying with a standard dict approach for simplicity and reliability
_active_locks = {}
_active_locks_lock = threading.Lock()

def get_video_lock(video_id: str):
    with _active_locks_lock:
        if video_id not in _active_locks:
            _active_locks[video_id] = threading.Lock()
        return _active_locks[video_id]

# ---------------------------------------------------------------------------
# Audio processing — single shared filter chain
#
# Both the live preview (/stream) and the saved file (/save) build their FFmpeg
# filter graph from build_filter_chain(). This guarantees "what you hear is what
# you get": there is exactly ONE definition of every effect, and exactly ONE
# lossy encode (cache source -> MP3), instead of the old 3-encode pydub pipeline.
# ---------------------------------------------------------------------------

# Corrective EQ presets (opt-in, tonal shaping). Conservative by design.
EQ_PRESETS = {
    'Classical':    "equalizer=f=60:width_type=o:w=1.2:g=8,equalizer=f=12000:width_type=o:w=1.2:g=6",
    'Electronic':   "equalizer=f=50:width_type=o:w=1.0:g=10,equalizer=f=15000:width_type=o:w=1.0:g=8",
    'Podcast':      "equalizer=f=200:width_type=o:w=2:g=-6,equalizer=f=3000:width_type=o:w=1:g=8",
    'Bass Boost':   "equalizer=f=60:width_type=o:w=1:g=10",
    'Treble Boost': "equalizer=f=12000:width_type=o:w=1:g=10",
    'Rock':         "equalizer=f=100:width_type=o:w=1:g=6,equalizer=f=1000:width_type=o:w=1:g=-4,equalizer=f=10000:width_type=o:w=1:g=6",
    'Pop':          "equalizer=f=100:width_type=o:w=1:g=-2,equalizer=f=1000:width_type=o:w=1:g=4,equalizer=f=10000:width_type=o:w=1:g=-2",
    'Jazz':         "equalizer=f=100:width_type=o:w=1:g=5,equalizer=f=1000:width_type=o:w=1:g=-2,equalizer=f=10000:width_type=o:w=1:g=3",
    'Acoustic':     "equalizer=f=100:width_type=o:w=1:g=3,equalizer=f=1000:width_type=o:w=1:g=2,equalizer=f=10000:width_type=o:w=1:g=5",
    'Lo-Fi':        "equalizer=f=200:width_type=o:w=1:g=-6,equalizer=f=8000:width_type=o:w=1:g=-6,lowpass=f=10000,highpass=f=200",
}

# Dynamic-range compression presets (compand: portable, no extra deps).
MBC_PRESETS = {
    'Smooth':    "compand=attacks=0.3:points=-80/-80|-45/-25|-27/-15|0/-6:gain=3",
    'Punchy':    "compand=attacks=0.1:points=-80/-80|-50/-30|-30/-15|0/-8:gain=5",
    'Broadcast': "compand=attacks=0.05:points=-80/-80|-55/-35|-35/-15|-10/-5|0/-3:gain=6",
}


# Enhancement modes — mutually exclusive "character" of the signal. Each is a
# distinct DSP recipe (not just an intensity), chosen at download/preview time.
# All are mono-safe (no stereo widening) so the original image is preserved.
ENHANCE_MODES = ('Restore', 'Vocal', 'Crisp', 'Warmth')


def _num(v, default, lo, hi):
    """A finite number within lo..hi; anything else (text, NaN, infinity) gives the default."""
    try:
        f = float(v)
    except (TypeError, ValueError):
        return default
    if f != f or f in (float("inf"), float("-inf")):
        return default
    return min(hi, max(lo, f))


EFFECT_KEYS = ("start_time", "end_time", "trim_silence", "silence_thresh", "eq_preset", "mbc_preset", "enhance_mode",
               "enhance_intensity", "normalize", "normalize_i", "original", "fx")


def merge_effects(stored: Optional[dict], changes: Optional[dict]) -> dict:
    """A stored effect set with changes over it, every known value checked (clean_effects); other keys kept."""
    stored = stored if isinstance(stored, dict) else {}
    merged = {**stored, **{k: v for k, v in (changes or {}).items() if k in EFFECT_KEYS}}
    return {**{k: v for k, v in stored.items() if k not in EFFECT_KEYS}, **clean_effects(merged)}


def clean_effects(eff: Optional[dict]) -> dict:
    """The stored effect set (sidecar `effects`, reprocess, uploads from a remote backend) with every value of the
    right kind and range, before it reaches a filter graph or a sidecar. Unknown keys are dropped; `fx` is kept only
    as the clamped Fx set."""
    eff = eff if isinstance(eff, dict) else {}
    out: dict = {}
    for k in ("start_time", "end_time"):
        if eff.get(k) is not None:
            v = _num(eff[k], None, 0, 7 * 24 * 3600)
            if v is not None:
                out[k] = v
    if "start_time" in out and "end_time" in out and out["end_time"] <= out["start_time"]:
        out.pop("end_time")
    for k in ("trim_silence", "normalize", "original"):
        if k in eff:
            out[k] = bool(eff[k])
    if "silence_thresh" in eff:
        out["silence_thresh"] = _num(eff["silence_thresh"], -40.0, -90, 0)
    if "normalize_i" in eff:
        out["normalize_i"] = _num(eff["normalize_i"], -16.0, -70, -5)
    if "enhance_intensity" in eff:
        out["enhance_intensity"] = _num(eff["enhance_intensity"], 1.5, 0, 3)
    for k, allowed in (("eq_preset", EQ_PRESETS), ("mbc_preset", MBC_PRESETS), ("enhance_mode", ENHANCE_MODES)):
        if k in eff:
            out[k] = eff[k] if isinstance(eff[k], str) and eff[k] in allowed else None
    if isinstance(eff.get("fx"), dict):
        from .fx_chain import Fx
        try:
            f = Fx.from_json(json.dumps(eff["fx"]))
            out["fx"] = {**f.render_dict(), "fade_in": f.fade_in, "fade_out": f.fade_out}
        except (ValueError, TypeError):
            pass
    return out


def build_enhance_filter(mode: Optional[str], intensity: float = 1.5) -> Optional[str]:
    """
    Returns the FFmpeg filter string for an enhancement mode, or None if disabled.

    intensity (1.0 / 1.5 / 2.0 -> Low / Mid / High) scales the amount per mode.

      Restore — regenerate highs lost to lossy AAC (aexciter + gentle high shelf).
                Subtle, the safe default.
      Crisp   — stronger top-end sparkle/air for dull or muffled sources.
      Vocal   — presence lift (2-5kHz) + mud cut (~300Hz) + a touch of air, so
                vocals/speech sit clearer. Good for covers, acoustic, podcasts.
      Warmth  — low-mid warmth + tame harsh upper-mids (de-harsh) for shrill or
                fatiguing recordings.
    """
    if not mode or mode in ('None', ''):
        return None

    # Pick low / mid / high value by intensity.
    def L(lo, mi, hi):
        return {1.0: lo, 1.5: mi, 2.0: hi}.get(round(intensity, 1), mi)

    if mode == 'Restore':
        amt, g = L(2.0, 3.0, 4.5), L(1.5, 2.5, 3.5)
        return (f"aexciter=level_in=1:level_out=1:amount={amt}:drive=8.5:blend=0:freq=7000:ceil=16000,"
                f"highshelf=g={g}:f=10000")

    if mode == 'Crisp':
        amt, g = L(3.5, 5.5, 7.5), L(3.0, 4.5, 6.0)
        return (f"aexciter=level_in=1:level_out=1:amount={amt}:drive=10:blend=0:freq=6000:ceil=17000,"
                f"highshelf=g={g}:f=9000")

    if mode == 'Vocal':
        pres, mud, air = L(2.0, 3.0, 4.0), L(2.0, 3.0, 4.0), L(1.5, 2.5, 3.5)
        return (f"equalizer=f=300:width_type=q:w=1.2:g=-{mud},"
                f"equalizer=f=3000:width_type=q:w=1.5:g={pres},"
                f"aexciter=level_in=1:level_out=1:amount={air}:drive=8:blend=0:freq=9000:ceil=16000")

    if mode == 'Warmth':
        warm, harsh, deess = L(1.5, 2.5, 3.5), L(2.0, 3.0, 4.0), L(0.10, 0.20, 0.30)
        return (f"equalizer=f=200:width_type=q:w=1.0:g={warm},"
                f"equalizer=f=4500:width_type=q:w=2.0:g=-{harsh},"
                f"deesser=i={deess}")

    return None


def build_filter_chain(
    start_time: Optional[float] = None,
    end_time: Optional[float] = None,
    eq_preset: Optional[str] = None,
    mbc_preset: Optional[str] = None,
    enhance_mode: Optional[str] = None,
    enhance_intensity: float = 1.5,
    normalize: bool = True,
    normalize_i: float = -16.0,
    original: bool = False,
    trim_silence: bool = False,
    silence_thresh: float = -40.0,
    include_range: bool = True,
    gain_db: Optional[float] = None,
) -> list:
    """
    Builds the ordered list of FFmpeg `-af` filters for a given set of effects.
    Used by BOTH preview streaming and final save so they are always identical.

    Order matters: range clip -> silence trim -> EQ -> compression -> restore ->
    loudness (last, so the limiter sees the fully processed signal).
    """
    filters = []

    # 1. Range clip first — so normalization analyses only the kept audio.
    if include_range and (start_time is not None or end_time is not None):
        t_start = float(start_time) if start_time else 0
        t_end = f":end={float(end_time)}" if end_time else ""
        filters.append(f"atrim=start={t_start}{t_end},asetpts=PTS-STARTPTS")

    # "Original" bypasses all tonal/dynamic processing (range clip still applies).
    if original:
        return filters

    # 2. Leading-silence removal (streamable; trailing is handled by the range
    #    end, which the UI snaps to the detected silence boundary).
    if trim_silence:
        filters.append(
            f"silenceremove=start_periods=1:start_threshold={float(silence_thresh)}dB:detection=peak"
        )

    # 3. Corrective EQ
    if eq_preset and eq_preset in EQ_PRESETS:
        filters.append(EQ_PRESETS[eq_preset])

    # 4. Dynamic-range compression
    if mbc_preset and mbc_preset in MBC_PRESETS:
        filters.append(MBC_PRESETS[mbc_preset])

    # 5. Enhancement mode (Restore / Vocal / Crisp / Warmth)
    enh = build_enhance_filter(enhance_mode, enhance_intensity)
    if enh:
        filters.append(enh)

    # 6. Loudness: a measured, fixed gain and a true-peak limiter (final stage), as in the preview and the effects
    #    export; never single-pass loudnorm, whose gain drifts with history (spec IMP-27). The gain comes from
    #    measured_gain() on this same chain; without one (`gain_db` None) only the limiter runs.
    if normalize:
        from .fx_chain import LIMIT_TP
        if gain_db is not None:
            filters.append(f"volume={float(gain_db):.2f}dB")
        filters.append(f"alimiter=limit={LIMIT_TP}:attack=5:release=50:level=disabled:latency=1")

    return filters


def measured_gain(input_path: str, filters: list, target_lufs: float) -> Optional[float]:
    """The fixed gain (dB) that brings the processed audio (input through `filters`) to `target_lufs`, measured over
    the whole of it (ebur128). None when it cannot be measured or is silent."""
    import subprocess
    cmd = ["ffmpeg", "-hide_banner", "-nostats", "-i", input_path, "-af", ",".join([*filters, "ebur128=framelog=quiet"]), "-f", "null", "-"]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=1800)
    except (OSError, subprocess.TimeoutExpired):
        return None
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr or "")
    if not m or float(m[-1]) <= -69:
        return None
    return max(-20.0, min(20.0, float(target_lufs) - float(m[-1])))


def get_audio_duration(path: str) -> Optional[float]:
    """Returns audio duration in seconds via ffprobe, or None on failure."""
    import subprocess
    try:
        out = subprocess.run(
            ['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration',
             '-of', 'default=noprint_wrappers=1:nokey=1', path],
            capture_output=True, text=True, timeout=15
        )
        return float(out.stdout.strip())
    except Exception:
        return None


# Codecs that carry full (lossless) detail. Used to decide the "auto" export
# format and whether an uploaded source is worth keeping lossless.
LOSSLESS_CODECS = {"flac", "alac", "wavpack", "tta", "tak", "ape", "mlp", "truehd"}


def probe_audio(path: str) -> dict:
    """
    Inspect an audio file via ffprobe. Returns
    {codec, sample_fmt, sample_rate, lossless} (best-effort, fields may be None).
    PCM (`pcm_*`) and the codecs in LOSSLESS_CODECS count as lossless.
    """
    import subprocess
    info = {"codec": None, "sample_fmt": None, "sample_rate": None, "lossless": False}
    try:
        out = subprocess.run(
            ['ffprobe', '-v', 'quiet', '-select_streams', 'a:0',
             '-show_entries', 'stream=codec_name,sample_fmt,sample_rate',
             '-of', 'default=noprint_wrappers=1', path],
            capture_output=True, text=True, timeout=15
        )
        for line in out.stdout.splitlines():
            if '=' in line:
                k, v = line.split('=', 1)
                if k in ('codec_name',):
                    info["codec"] = v.strip()
                elif k == 'sample_fmt':
                    info["sample_fmt"] = v.strip()
                elif k == 'sample_rate':
                    info["sample_rate"] = v.strip()
        c = info["codec"] or ""
        info["lossless"] = c in LOSSLESS_CODECS or c.startswith("pcm_")
    except Exception:
        pass
    return info


def resolve_output_format(output_format: Optional[str], source_path: Optional[str] = None) -> str:
    """Resolve 'auto' to a concrete format: lossless source -> flac, else mp3."""
    fmt = (output_format or "mp3").lower()
    if fmt == "auto":
        return "flac" if (source_path and probe_audio(source_path).get("lossless")) else "mp3"
    return fmt if fmt in ("mp3", "flac", "wav") else "mp3"


def _encode_args(output_format: str, sample_fmt: Optional[str] = None) -> list:
    """FFmpeg output codec args for a concrete (already-resolved) format."""
    fmt = output_format
    if fmt == "flac":
        return ['-c:a', 'flac']                       # preserve source rate
    if fmt == "wav":
        hi = bool(sample_fmt and ('s32' in sample_fmt or 's24' in sample_fmt or
                                  'flt' in sample_fmt or 'dbl' in sample_fmt))
        return ['-c:a', 'pcm_s24le' if hi else 'pcm_s16le']
    return ['-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '320k']   # mp3


def process_audio(
    input_path: str,
    output_path: str,
    total_duration: Optional[float] = None,
    progress_cb: Optional[callable] = None,
    **effect_kwargs,
) -> str:
    """
    Single-pass FFmpeg encode: cache source -> processed MP3 (320k).

    Replaces the old multi-encode pipeline (yt-dlp mp3 + pydub trim + ffmpeg fx),
    so there is exactly one lossy stage. Streams FFmpeg's `-progress` output and
    reports 0-100 via progress_cb for real-time UI updates.
    """
    import subprocess

    # Output codec is chosen by output_format ('mp3'|'flac'|'wav'); 'auto' resolves
    # against the source. sample_fmt (probed upstream) picks WAV bit depth. These
    # are NOT effect filters, so pop them before build_filter_chain.
    output_format = effect_kwargs.pop('output_format', 'mp3')
    sample_fmt = effect_kwargs.pop('sample_fmt', None)
    output_format = resolve_output_format(output_format, input_path)

    fx = effect_kwargs.pop('fx', None)
    if fx is not None:
        cmd = _fx_export_cmd(input_path, fx, {**effect_kwargs, '_source_duration': get_audio_duration(input_path)})
    else:
        filters = build_filter_chain(**effect_kwargs)
        if effect_kwargs.get('normalize', True) and not effect_kwargs.get('original'):
            # Loudness: measure the processed audio first, then a fixed gain before the limiter (IMP-27).
            plain = build_filter_chain(**{**effect_kwargs, 'normalize': False})
            gain = measured_gain(input_path, plain, effect_kwargs.get('normalize_i', -16.0))
            filters = build_filter_chain(**{**effect_kwargs, 'gain_db': gain})
        cmd = ['ffmpeg', '-y', '-i', input_path]
        if filters:
            cmd.extend(['-af', ",".join(filters)])
        cmd.extend(['-map', 'a'])
    cmd.extend(_encode_args(output_format, sample_fmt))
    cmd.extend(['-progress', 'pipe:1', '-nostats', output_path])

    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    try:
        for line in proc.stdout:
            line = line.strip()
            if line.startswith('out_time_us=') and total_duration and progress_cb:
                raw = line.split('=', 1)[1]
                if raw.isdigit():
                    pct = min(99.0, (int(raw) / 1_000_000.0) / total_duration * 100.0)
                    progress_cb(pct)
            elif line == 'progress=end' and progress_cb:
                progress_cb(100.0)
    finally:
        proc.wait()

    if proc.returncode != 0:
        err = proc.stderr.read() if proc.stderr else ''
        raise RuntimeError(f"FFmpeg processing failed: {err[-500:]}")
    return output_path


def _fx_export_cmd(input_path: str, fx, kw: dict) -> list:
    """ffmpeg input + filter graph for an export with the preview's effect chain (fx_chain.Fx), so the saved
    file sounds like the preview: same filters, same measured loudness gain, same latency compensation."""
    from . import preview_chunks
    from .fx_chain import SR, graph, inputs_for, sofa_path
    pre = []
    start, end = kw.get('start_time'), kw.get('end_time')
    if start is not None or end is not None:
        pre.append(f"atrim=start={float(start or 0)}{f':end={float(end)}' if end else ''},asetpts=PTS-STARTPTS")
    if kw.get('trim_silence') and not fx.original:
        pre.append(f"silenceremove=start_periods=1:start_threshold={float(kw.get('silence_thresh', -40.0))}dB:detection=peak")
    if not fx.original and (fx.speed != 1.0 or fx.tempo != 1.0 or fx.key or fx.hp3d):
        pre.append(f"aresample={SR}")   # these stages assume the 48 kHz the preview runs at
    gain = preview_chunks.export_gain(input_path, fx)
    g = graph(fx, t0=(start or 0) / fx.eff, gain_db=gain, pre=pre, ir=preview_chunks.impulses(), sofa=sofa_path())
    lat = preview_chunks.latency(fx)
    if lat > 0:      # the chain runs late: drop its first samples, keep the length
        g = g.replace("[out]", f",atrim=start_sample={lat},asetpts=PTS-STARTPTS,apad=pad_len={lat}[out]")
    elif lat < 0:
        g = g.replace("[out]", f",adelay=delays={-lat}S:all=1[out]")
    fades = []
    if fx.fade_in:
        fades.append(f"afade=t=in:d={fx.fade_in:g}")
    if fx.fade_out:
        # The clip's length in mix time. With Trim silence the UI already snaps Start to the silence boundary,
        # so silenceremove takes (almost) nothing more and this lands on the real end.
        total = kw.get('_source_duration') or 0
        clip = ((end if end is not None else total) - (start or 0)) / fx.eff
        if clip > fx.fade_out:
            fades.append(f"afade=t=out:st={clip - fx.fade_out:.3f}:d={fx.fade_out:g}")
    if fades:
        g = g.replace("[out]", "," + ",".join(fades) + "[out]")
    return ['ffmpeg', '-y', '-i', input_path, *inputs_for(fx, preview_chunks.impulses()),
            '-filter_complex', g, '-map', '[out]']


def render_track(
    url: str,
    output_dir: str = ".",
    filename: Optional[str] = None,
    start_time: Optional[float] = None,
    end_time: Optional[float] = None,
    trim_silence_flag: bool = False,
    silence_thresh: float = -40.0,
    eq_preset: Optional[str] = None,
    mbc_preset: Optional[str] = None,
    enhance_mode: Optional[str] = None,
    enhance_intensity: float = 1.5,
    normalize: bool = True,
    normalize_i: float = -16.0,
    original: bool = False,
    user_metadata: Optional[dict] = None,
    cache_dir: Optional[str] = None,
    on_progress: Optional[callable] = None,
    output_format: str = "mp3",
    source_path: Optional[str] = None,
    fx=None,
) -> str:
    """
    Produces a processed audio file from a source link — or, when `source_path`
    is given, from an already-cached source (e.g. an uploaded file) — using the
    unified pipeline:

        1. Ensure the source is cached (download once; skipped if source_path set).
        2. Single FFmpeg pass: source -> effects -> chosen format (one encode).
        3. Embed metadata + cover art (ID3 for mp3/wav, Vorbis for flac).

    output_format: 'mp3' | 'flac' | 'wav' | 'auto' (auto -> flac if the source is
    lossless, else mp3). Returns the path to the finished file.
    """
    import subprocess

    output_dir = os.path.abspath(output_dir)
    os.makedirs(output_dir, exist_ok=True)

    if cache_dir is None:
        import tempfile
        cache_dir = os.path.join(tempfile.gettempdir(), "yt2mp3_cache")
    os.makedirs(cache_dir, exist_ok=True)

    def _phase(name):
        return (lambda p: on_progress(name, p)) if on_progress else None

    user_metadata = user_metadata or {}
    is_upload = source_path is not None

    # 1. Get the source: an uploaded/cached file as-is, or the best audio the source plugin gives.
    if is_upload:
        cache_file = source_path
        if _phase('cache'):
            _phase('cache')(100.0)
    else:
        from . import sources
        cache_file = sources.fetch_to_cache(url, cache_dir, progress_cb=_phase('cache'))
        if _phase('cache'):
            _phase('cache')(100.0)

    # Resolve the concrete output format + extension (auto inspects the source).
    fmt = resolve_output_format(output_format, cache_file)
    sample_fmt = probe_audio(cache_file).get("sample_fmt") if fmt == "wav" else None
    output_path = os.path.join(output_dir, f"{filename}.{fmt}")

    # Duration of the processed clip (for accurate progress %).
    src_duration = get_audio_duration(cache_file)
    if start_time is not None or end_time is not None:
        clip_end = end_time if end_time is not None else (src_duration or 0)
        total_duration = max(0.0, clip_end - (start_time or 0)) or None
    else:
        total_duration = src_duration

    # 2. Single processing pass (source -> processed output in `fmt`).
    process_audio(
        cache_file,
        output_path,
        total_duration=total_duration,
        progress_cb=_phase('process'),
        start_time=start_time,
        end_time=end_time,
        eq_preset=eq_preset,
        mbc_preset=mbc_preset,
        enhance_mode=enhance_mode,
        enhance_intensity=enhance_intensity,
        normalize=normalize,
        normalize_i=normalize_i,
        original=original,
        trim_silence=trim_silence_flag,
        silence_thresh=silence_thresh,
        output_format=fmt,
        sample_fmt=sample_fmt,
        fx=fx,
    )

    # 3. Metadata + cover art.
    if os.path.exists(output_path):
        # The source's cover, from its plugin, only for linked sources without a custom cover.
        if not is_upload and not user_metadata.get('thumbnail_base64'):
            from . import sources
            data = sources.cover(url)
            if data:
                user_metadata['source_cover'] = data

        try:
            embed_metadata(
                output_path,
                output_format=fmt,
                source_url=(url if not is_upload else f"upload:{filename}"),
                eq_preset=eq_preset if not original else None,
                mbc_preset=mbc_preset if not original else None,
                normalize=normalize if not original else False,
                normalize_i=normalize_i,
                enhance_mode=enhance_mode if not original else None,
                trim_silence=trim_silence_flag if not original else False,
                original=original,
                thumbnail_path=None,
                user_metadata=user_metadata,
            )
        except Exception as e:
            print(f"Warning: Metadata embedding failed: {str(e)}")

    return output_path


def get_silence_offsets(audio_path: str, silence_thresh: float = -40.0):
    """
    Leading and trailing silence of an audio file, in seconds (ffmpeg's silencedetect, one pass).
    Used only for silence ANALYSIS (drawing the UI overlay / snapping the range slider) — never for re-encoding.
    """
    import subprocess
    try:
        duration = get_audio_duration(audio_path)
        if not duration:
            raise ValueError("no duration")
        p = subprocess.run(
            ['ffmpeg', '-hide_banner', '-nostats', '-i', audio_path,
             '-af', f'silencedetect=noise={float(silence_thresh)}dB:d=0.001', '-f', 'null', '-'],
            capture_output=True, text=True, timeout=120)
        if p.returncode != 0:
            raise ValueError((p.stderr or "ffmpeg failed").strip().splitlines()[-1])
        spans = []  # [start, end or None]
        for line in p.stderr.splitlines():
            if 'silence_start:' in line:
                spans.append([float(line.split('silence_start:')[1].split()[0]), None])
            elif 'silence_end:' in line and spans:
                spans[-1][1] = float(line.split('silence_end:')[1].split('|')[0].strip())
        lead = trail = 0.0
        if spans and spans[0][0] <= 0.005 and spans[0][1] is not None:
            lead = spans[0][1]
        if spans and (spans[-1][1] is None or spans[-1][1] >= duration - 0.005):
            trail = duration - spans[-1][0]
        # Prevent everything being marked as silence
        if lead + trail >= duration:
            return 0.0, 0.0
        return round(lead, 3), round(max(0.0, trail), 3)
    except Exception as e:
        print(f"Error getting silence offsets for {audio_path}: {e}")
        # If file is corrupted, try to remove it — but only from the working
        # cache, never from the permanent originals archive.
        try:
            p = audio_path.lower()
            in_cache = (("yt2mp3" in p or "ametone" in p or "cache" in p
                         or f"{os.sep}work{os.sep}" in audio_path)
                        and f"{os.sep}originals{os.sep}" not in audio_path)
            if in_cache and os.path.exists(audio_path):
                os.remove(audio_path)
                print(f"Removed corrupted cache file: {audio_path}")
        except Exception:
            pass
        return 0.0, 0.0


def _sniff_mime(data: bytes) -> str:
    """Best-effort image MIME from magic bytes (fallback when Pillow absent)."""
    if data[:4] == b'\x89PNG':
        return 'image/png'
    if data[:4] == b'RIFF':
        return 'image/webp'
    return 'image/jpeg'


def normalize_cover(raw: bytes, max_side: int = 1000):
    """
    Standardize cover art for embedding: convert to JPEG, keep aspect ratio
    (no crop, no distortion), cap the longest side at max_side. This avoids the
    webp/format/resolution issues some players (incl. Jellyfin) hit with raw
    source thumbnails.

    Returns (bytes, mime). Falls back to (raw, sniffed_mime) if Pillow is
    unavailable or the image can't be decoded.
    """
    if not raw:
        return None, 'image/jpeg'
    if not PIL_AVAILABLE:
        return raw, _sniff_mime(raw)
    try:
        img = Image.open(BytesIO(raw))
        # Flatten alpha/palette onto white so JPEG is valid.
        if img.mode in ('RGBA', 'LA', 'P'):
            img = img.convert('RGBA')
            bg = Image.new('RGB', img.size, (255, 255, 255))
            bg.paste(img, mask=img.split()[-1])
            img = bg
        else:
            img = img.convert('RGB')
        # A video frame a downloader padded into a square: saved without the bars (coverfit.py).
        from .coverfit import trim_bars
        img = trim_bars(img)
        # thumbnail() only downscales and preserves aspect ratio.
        img.thumbnail((max_side, max_side), Image.LANCZOS)
        buf = BytesIO()
        img.save(buf, format='JPEG', quality=88, optimize=True)
        return buf.getvalue(), 'image/jpeg'
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as e:
        print(f"Warning: cover refused, too many pixels: {e}")
        return None, None  # never kept as it is: everything that shows it would decode it
    except Exception as e:
        print(f"Warning: cover normalization failed, embedding raw: {e}")
        return raw, _sniff_mime(raw)


def _processing_summary(eq_preset, mbc_preset, normalize, normalize_i,
                        enhance_mode, trim_silence, original) -> str:
    """Human-readable 'Processing: …' string shared across tag formats."""
    parts = []
    if original:
        parts.append("Original (no processing)")
    else:
        if eq_preset: parts.append(f"EQ: {eq_preset}")
        if mbc_preset: parts.append(f"Compression: {mbc_preset}")
        if normalize: parts.append(f"Normalized: {normalize_i} LUFS")
        if enhance_mode and enhance_mode not in ('None', ''):
            parts.append(f"Enhance: {enhance_mode}")
        if trim_silence: parts.append("Silence Trimmed")
    return ", ".join(parts) if parts else "No processing"


def embed_metadata(audio_path, output_format=None, **kwargs):
    """
    Format-aware metadata embedder. Dispatches on the file's container:
    mp3/wav -> ID3 (rich), flac/ogg/opus -> Vorbis comments + Picture, m4a -> MP4 atoms. `output_format`
    is optional; if omitted the extension decides.
    """
    fmt = (output_format or os.path.splitext(audio_path)[1].lstrip('.')).lower()
    if fmt in VORBIS_EXTS:
        return embed_flac_metadata(audio_path, **kwargs)
    if fmt in MP4_EXTS:
        from .tags_mp4 import embed_mp4_metadata
        return embed_mp4_metadata(audio_path, **kwargs)
    return embed_custom_metadata(audio_path, container=fmt, **kwargs)


VORBIS_EXTS = ("flac", "ogg", "oga", "opus")
MP4_EXTS = ("m4a", "m4b", "mp4")
# Every format whose tags Ametone writes (the rest keep theirs).
TAGGED_EXTS = ("mp3", "wav") + VORBIS_EXTS + MP4_EXTS

_JELLYFIN_KEYS = {"album artist", "albumartist", "track", "track number", "tracknumber", "disc", "disc number", "discnumber"}


def _artist_list(md: dict) -> list:
    delim = md.get('delimiter', '|') or '|'
    return [a.strip() for a in str(md.get('artist') or '').split(delim) if a.strip()]


def _jellyfin_fields(md: dict):
    """Album artist (a custom "Album Artist" tag, else the first artist), track and disc number (custom tags
    "Track" / "Disc"): the tags Jellyfin groups albums by."""
    custom = {str(t.get('key') or '').strip().lower(): str(t.get('value') or '').strip()
              for t in md.get('custom_tags') or []}
    pick = lambda *keys: next((custom[k] for k in keys if custom.get(k)), "")  # noqa: E731
    names = _artist_list(md)
    album_artist = pick("album artist", "albumartist") or (names[0] if names and md.get('album') else "")
    return album_artist, pick("track", "track number", "tracknumber"), pick("disc", "disc number", "discnumber")


def write_folder_cover(audio_path: str, data: bytes) -> None:
    """`cover.jpg` beside a track in its own folder (an album folder, e.g. from a folder import), for players that
    read folder art. Never in the library's top folder, where tracks of many albums sit together, and never over
    an image that is already there."""
    try:
        from .config import DOWNLOAD_DIR
        folder = os.path.dirname(os.path.abspath(audio_path))
        if not DOWNLOAD_DIR or folder == os.path.abspath(DOWNLOAD_DIR):
            return
        if any(os.path.exists(os.path.join(folder, n)) for n in ("cover.jpg", "folder.jpg", "cover.png", "folder.png")):
            return
        with open(os.path.join(folder, "cover.jpg"), "wb") as fh:
            fh.write(data)
    except Exception:
        pass


def embed_custom_metadata(
    audio_path: str,
    source_url: str,
    eq_preset: Optional[str] = None,
    mbc_preset: Optional[str] = None,
    normalize: bool = False,
    normalize_i: float = -16.0,
    enhance_mode: Optional[str] = None,
    trim_silence: bool = False,
    original: bool = False,
    thumbnail_path: Optional[str] = None,
    user_metadata: Optional[dict] = None,
    replace: bool = True,
    container: str = "mp3",
):
    """
    Embeds metadata via mutagen ID3 tags into an MP3 (or, when container='wav',
    a WAV — mutagen stores ID3 in a RIFF chunk; support is thinner but works).

    Supports standard tags: title (TIT2), artist (TPE1), album (TALB),
    genre (TCON), year (TDRC), composer (TPE3), cover art (APIC),
    and custom tags (TXXX).

    user_metadata can contain:
        - title, artist, album, genre, year, composer: standard tags
        - custom_tags: list of {key, value} dicts
        - thumbnail_base64: base64-encoded image for cover art
    """
    import base64
    from mutagen.mp3 import MP3
    from mutagen.id3 import ID3, TIT2, TIT3, TPE1, TALB, TCON, TDRC, TPE3, COMM, TXXX, APIC, ID3NoHeaderError

    user_metadata = user_metadata or {}

    try:
        # Load or create ID3 tags (WAV uses mutagen.wave.WAVE, also ID3-backed).
        if container == "wav":
            from mutagen.wave import WAVE
            audio = WAVE(audio_path)
            if audio.tags is None:
                audio.add_tags()
        else:
            try:
                audio = MP3(audio_path, ID3=ID3)
                if audio.tags is None:
                    audio.add_tags()
            except ID3NoHeaderError:
                audio = MP3(audio_path)
                audio.add_tags()

        tags = audio.tags

        # On a re-tag we wipe every existing frame first — APIC/TXXX/COMM are
        # keyed by `desc`, so a plain add() would let stale custom tags or a
        # second cover accumulate. Carry the existing cover forward when the
        # caller didn't supply a new one, so re-tagging never drops album art.
        carried_cover = None
        if replace and tags is not None:
            if not (user_metadata.get('thumbnail_base64') or
                    user_metadata.get('source_cover')):
                apic = tags.getall('APIC')
                if apic:
                    carried_cover = apic[0]
            # clear() wipes frames in memory; the single audio.save() below
            # persists. (delete() would hit the file immediately and needs a
            # filename the freshly-created tag object doesn't have.)
            tags.clear()

        # Standard ID3 tags
        if user_metadata.get('title'):
            tags.add(TIT2(encoding=3, text=user_metadata['title']))
        if user_metadata.get('artist'):
            # Each artist is its own value in TPE1 (and in TXXX ARTISTS, as Picard writes it): Jellyfin makes its
            # artists from TPE1's values (checked with Jellyfin 12.4; a joined string became one artist "A|B"). The
            # form as typed, with the user's separator, is kept in TXXX "DISPLAY ARTIST".
            names = _artist_list(user_metadata) or [user_metadata['artist']]
            tags.add(TPE1(encoding=3, text=names))
            if len(names) > 1:
                tags.add(TXXX(encoding=3, desc='ARTISTS', text=names))
                tags.add(TXXX(encoding=3, desc='DISPLAY ARTIST', text=user_metadata['artist']))
        album_artist, track_no, disc_no = _jellyfin_fields(user_metadata)
        if album_artist:
            from mutagen.id3 import TPE2
            tags.add(TPE2(encoding=3, text=album_artist))
        if track_no:
            from mutagen.id3 import TRCK
            tags.add(TRCK(encoding=3, text=track_no))
        if disc_no:
            from mutagen.id3 import TPOS
            tags.add(TPOS(encoding=3, text=disc_no))
        if user_metadata.get('album'):
            # Album may be multi-value (delimiter-joined). The first is the
            # canonical TALB (Jellyfin-compatible single album); the full list
            # additionally lands in a TXXX 'ALBUMS' frame.
            delim = user_metadata.get('delimiter', '|')
            album_list = [a.strip() for a in user_metadata['album'].split(delim) if a.strip()]
            if album_list:
                tags.add(TALB(encoding=3, text=album_list[0]))
                if len(album_list) > 1:
                    tags.add(TXXX(encoding=3, desc='ALBUMS', text=album_list))  # one value each (ID3v2.4)
        if user_metadata.get('genre'):
            # One value per genre (ID3v2.4 keeps several values in one frame; Jellyfin, Navidrome, Picard and foobar
            # read them as separate genres), in Title Case. The separator is only for typing (owner, 2026-12-07).
            delim = user_metadata.get('delimiter', '|')
            genres = [g.strip().title() for g in user_metadata['genre'].split(delim) if g.strip()]
            if genres:
                tags.add(TCON(encoding=3, text=genres))
        if user_metadata.get('year'):
            tags.add(TDRC(encoding=3, text=user_metadata['year']))
        if user_metadata.get('composer'):
            tags.add(TPE3(encoding=3, text=user_metadata['composer']))
        tags.delall('TIT3')
        if user_metadata.get('subtitle'):   # ID3's subtitle frame ("Subtitle/Description refinement")
            tags.add(TIT3(encoding=3, text=user_metadata['subtitle']))
        
        # Build processing description for comment
        processing_info = _processing_summary(eq_preset, mbc_preset, normalize,
                                              normalize_i, enhance_mode, trim_silence, original)
        # The source address lives in one tag (TXXX source_url); Comment says only how the audio was processed, and
        # is left out when nothing was (owner, 2026-12-07).
        if processing_info != "No processing":
            tags.add(COMM(encoding=3, lang='eng', desc='', text=f"Processing: {processing_info}"))
        if source_url:
            tags.add(TXXX(encoding=3, desc='source_url', text=source_url))
        
        # Custom tags — map known keys to proper ID3 frames, rest as TXXX
        for tag in user_metadata.get('custom_tags', []):
            key = tag.get('key', '').strip()
            value = tag.get('value', '').strip()
            if key and value:
                if key.lower() == 'composer':
                    tags.add(TPE3(encoding=3, text=value))
                elif key.lower() in _JELLYFIN_KEYS:
                    continue  # written above as TPE2 / TRCK / TPOS
                else:
                    tags.add(TXXX(encoding=3, desc=key, text=value))
        
        # Cover art - custom upload takes priority over the source cover.
        # All art is normalized to JPEG (aspect kept, capped ~1000px) so
        # players like Jellyfin get a consistent, well-formed cover.
        raw_cover = None
        if user_metadata.get('thumbnail_base64'):
            try:
                raw_cover = base64.b64decode(user_metadata['thumbnail_base64'])
            except Exception as e:
                print(f"Warning: Custom thumbnail decode failed: {e}")
                raw_cover = None
        if not raw_cover and user_metadata.get('source_cover'):
            raw_cover = user_metadata['source_cover']

        if raw_cover:
            cover_data, cover_mime = normalize_cover(raw_cover)
            if cover_data:
                tags.add(APIC(encoding=3, mime=cover_mime, type=3,
                              desc='Cover', data=cover_data))
                write_folder_cover(audio_path, cover_data)
        elif carried_cover is not None:
            # No new cover supplied on a re-tag — keep the existing one.
            tags.add(carried_cover)

        audio.save()
        print(f"Metadata embedded successfully into {audio_path}")

    except Exception as e:
        print(f"Error embedding metadata with mutagen: {e}")


def embed_flac_metadata(
    audio_path: str,
    source_url: str,
    eq_preset: Optional[str] = None,
    mbc_preset: Optional[str] = None,
    normalize: bool = False,
    normalize_i: float = -16.0,
    enhance_mode: Optional[str] = None,
    trim_silence: bool = False,
    original: bool = False,
    thumbnail_path: Optional[str] = None,
    user_metadata: Optional[dict] = None,
    replace: bool = True,
):
    """
    Embed metadata into a FLAC, Ogg Vorbis or Opus file: Vorbis comments for the text fields plus a Picture block
    for cover art (normalized to JPEG, like the MP3 path; in Ogg the block goes into METADATA_BLOCK_PICTURE).
    """
    import base64
    from mutagen import File as MFile
    from mutagen.flac import FLAC, Picture
    from mutagen.id3 import PictureType

    user_metadata = user_metadata or {}
    try:
        audio = MFile(audio_path)
        if audio is None:
            raise ValueError("not readable as audio")
        if audio.tags is None:
            audio.add_tags()
        flac = isinstance(audio, FLAC)

        def pictures() -> list:
            if flac:
                return list(audio.pictures)
            out = []
            for b in audio.get('metadata_block_picture') or []:
                try:
                    out.append(Picture(base64.b64decode(b)))
                except Exception:
                    pass
            return out

        def add_picture(pic) -> None:
            if flac:
                audio.add_picture(pic)
            else:
                audio['METADATA_BLOCK_PICTURE'] = [base64.b64encode(pic.write()).decode('ascii')]

        # Carry the existing cover forward on a re-tag when no new one is given.
        carried = None
        if replace:
            had = pictures()
            if not (user_metadata.get('thumbnail_base64') or
                    user_metadata.get('source_cover')) and had:
                carried = had[0]
            audio.clear()
            if flac:
                audio.clear_pictures()

        def setc(key, val):
            if val:
                audio[key] = str(val)

        setc('TITLE', user_metadata.get('title'))
        names = _artist_list(user_metadata)
        if names:
            audio['ARTIST'] = names  # one value per artist (Jellyfin's artists come from these); typed form below
        if len(names) > 1:
            audio['ARTISTS'] = names
            audio['DISPLAY ARTIST'] = user_metadata['artist']
        album_artist, track_no, disc_no = _jellyfin_fields(user_metadata)
        setc('ALBUMARTIST', album_artist)
        setc('TRACKNUMBER', track_no)
        setc('DISCNUMBER', disc_no)
        if user_metadata.get('album'):
            # First album = canonical ALBUM; full list as multi-value ALBUMS
            # (Vorbis comments support real multi-value fields natively).
            delim = user_metadata.get('delimiter', '|')
            album_list = [a.strip() for a in user_metadata['album'].split(delim) if a.strip()]
            if album_list:
                audio['ALBUM'] = album_list[0]
                if len(album_list) > 1:
                    audio['ALBUMS'] = album_list
        setc('DATE', user_metadata.get('year'))
        setc('COMPOSER', user_metadata.get('composer'))
        setc('SUBTITLE', user_metadata.get('subtitle'))
        if user_metadata.get('genre'):
            delim = user_metadata.get('delimiter', '|')
            genres = [g.strip().title() for g in user_metadata['genre'].split(delim) if g.strip()]
            if genres:
                audio['GENRE'] = genres  # repeated GENRE fields: one per genre

        processing_info = _processing_summary(eq_preset, mbc_preset, normalize,
                                              normalize_i, enhance_mode, trim_silence, original)
        if processing_info != "No processing":  # Comment: only how it was processed (the source: SOURCE_URL)
            audio['COMMENT'] = f"Processing: {processing_info}"
        if source_url:
            audio['SOURCE_URL'] = source_url

        for tag in user_metadata.get('custom_tags', []):
            key = (tag.get('key') or '').strip()
            value = (tag.get('value') or '').strip()
            if not key or not value or key.lower() in _JELLYFIN_KEYS:
                continue
            audio['COMPOSER' if key.lower() == 'composer' else key.upper()] = value

        # Cover: custom upload > source cover > carried-forward.
        raw_cover = None
        if user_metadata.get('thumbnail_base64'):
            try:
                raw_cover = base64.b64decode(user_metadata['thumbnail_base64'])
            except Exception:
                raw_cover = None
        if not raw_cover and user_metadata.get('source_cover'):
            raw_cover = user_metadata['source_cover']

        if raw_cover:
            data, mime = normalize_cover(raw_cover)
            if data:
                pic = Picture()
                pic.type = PictureType.COVER_FRONT
                pic.mime = mime
                pic.data = data
                add_picture(pic)
                write_folder_cover(audio_path, data)
        elif carried is not None:
            add_picture(carried)

        audio.save()
        print(f"Vorbis metadata embedded successfully into {audio_path}")
    except Exception as e:
        print(f"Error embedding FLAC metadata: {e}")


_PARTIAL_SUFFIXES = (".part", ".ytdl", ".tmp", ".temp")


def is_partial_download(path: str) -> bool:
    """yt-dlp in-progress files (<id>.webm.part, .part-FragN, .ytdl) are never a finished source."""
    name = os.path.basename(path)
    return name.endswith(_PARTIAL_SUFFIXES) or ".part-" in name


def find_cache_file(cache_dir: str, video_id: str) -> Optional[str]:
    """Return the finished cached bestaudio path for a video_id, or None."""
    for f in sorted(glob.glob(os.path.join(cache_dir, f"{video_id}.*"))):
        if is_partial_download(f):
            continue
        if os.path.exists(f) and os.path.getsize(f) > 1024:
            return f
    return None


def archive_original(cache_dir: str, video_id: str, originals_dir: str) -> Optional[str]:
    """
    Copy the cached source audio into the permanent originals store so a track
    can be reprocessed later without re-downloading. Copy (not move) — the cache
    is still used for previews. Returns the originals path, or None if no cache.
    """
    src = find_cache_file(cache_dir, video_id)
    if not src:
        return None
    os.makedirs(originals_dir, exist_ok=True)
    ext = os.path.splitext(src)[1]
    dest = os.path.join(originals_dir, f"{video_id}{ext}")
    if not os.path.exists(dest):
        shutil.copy2(src, dest)
    return dest


def find_original(originals_dir: str, video_id: str) -> Optional[str]:
    """Return the archived original audio path for a video_id, or None."""
    for f in glob.glob(os.path.join(originals_dir, f"{video_id}.*")):
        if os.path.exists(f):
            return f
    return None


def read_audio_tags(path: str) -> dict:
    """
    Read common metadata + embedded cover from any audio file (mp3/flac/m4a/ogg/
    wav…) via mutagen. Returns {title, artist, album, year, genre, composer,
    cover:(bytes,mime)|None}; fields are None when absent. Best-effort.
    """
    from mutagen import File as MFile
    out = {"title": None, "artist": None, "album": None, "year": None, "genre": None, "composer": None,
           "subtitle": None, "cover": None, "albumartist": None, "tracknumber": None, "discnumber": None}
    # Text fields via the "easy" interface (uniform keys across ID3/Vorbis/MP4).
    try:
        easy = MFile(path, easy=True)
        if easy is not None and easy.tags:
            g = lambda k: (easy.get(k) or [None])[0]
            out["title"] = g("title")
            artists = [a for a in (easy.get("artist") or []) if a]
            out["artist"] = "|".join(artists) if len(artists) > 1 else g("artist")  # several values: one each
            out["albumartist"] = g("albumartist")
            out["tracknumber"] = (g("tracknumber") or "").split("/")[0] or None
            out["discnumber"] = (g("discnumber") or "").split("/")[0] or None
            out["album"] = g("album")
            genres = [x for x in (easy.get("genre") or []) if x]
            out["genre"] = "|".join(genres) if len(genres) > 1 else g("genre")  # several values: one each
            out["composer"] = g("composer")
            date = g("date") or g("year")
            if date:
                out["year"] = str(date)[:4]
    except Exception:
        pass
    # Cover art (format-specific).
    try:
        raw = MFile(path)
        cover = None
        tags = getattr(raw, "tags", None)
        if tags is not None and hasattr(tags, "getall") and tags.getall("TIT3"):
            out["subtitle"] = str(tags.getall("TIT3")[0].text[0])
        elif tags is not None and hasattr(tags, "get") and not hasattr(tags, "getall"):
            v = tags.get("SUBTITLE") or tags.get("subtitle")    # Vorbis comments (FLAC/Ogg)
            if v:
                out["subtitle"] = v[0] if isinstance(v, list) else str(v)
        if tags is not None and hasattr(tags, "getall"):      # Picard-style ARTISTS (separate values)
            many = [str(x) for f in tags.getall("TXXX:ARTISTS") for x in f.text if str(x).strip()]
            if len(many) > 1:
                out["artist"] = "|".join(many)
        elif tags is not None and hasattr(tags, "get"):
            many = [x for x in (tags.get("ARTISTS") or []) if x]
            if len(many) > 1:
                out["artist"] = "|".join(many)
        if tags is not None and hasattr(tags, "getall"):      # ID3 (mp3/wav)
            apic = tags.getall("APIC")
            if apic:
                cover = (apic[0].data, apic[0].mime or "image/jpeg")
        if cover is None and getattr(raw, "pictures", None):  # FLAC
            p = raw.pictures[0]
            cover = (p.data, p.mime or "image/jpeg")
        if cover is None and tags is not None and not hasattr(tags, "getall") and hasattr(tags, "get"):  # Ogg
            for b in tags.get("metadata_block_picture") or []:
                try:
                    import base64
                    from mutagen.flac import Picture
                    p = Picture(base64.b64decode(b))
                    cover = (p.data, p.mime or "image/jpeg")
                    break
                except Exception:
                    pass
        if cover is None and tags is not None and "covr" in getattr(tags, "keys", lambda: [])():
            covr = tags["covr"]
            if covr:
                import mutagen.mp4 as _mp4
                mime = "image/png" if covr[0].imageformat == _mp4.MP4Cover.FORMAT_PNG else "image/jpeg"
                cover = (bytes(covr[0]), mime)
        out["cover"] = cover
    except Exception:
        pass
    if out["cover"] is None:  # no embedded art: the folder's (cover.jpg / folder.jpg), as Jellyfin reads it
        out["cover"] = folder_cover(path)
    return out


def folder_cover(path: str):
    """(bytes, mime) of a cover image beside the file, or None. Never the library's top folder's."""
    folder = os.path.dirname(os.path.abspath(path))
    try:
        from .config import DOWNLOAD_DIR
        if DOWNLOAD_DIR and folder == os.path.abspath(DOWNLOAD_DIR):
            return None
    except Exception:
        pass
    for n in ("cover.jpg", "folder.jpg", "front.jpg", "cover.png", "folder.png"):
        p = os.path.join(folder, n)
        if os.path.isfile(p):
            try:
                with open(p, "rb") as fh:
                    return fh.read(), "image/png" if n.endswith(".png") else "image/jpeg"
            except OSError:
                return None
    return None


def read_cover(mp3_path: str):
    """Return (bytes, mime) of the front cover: embedded in any format, else the folder's cover image, or None."""
    try:
        from mutagen.id3 import ID3
        apics = ID3(mp3_path).getall('APIC')
        if apics:
            return apics[0].data, (apics[0].mime or 'image/jpeg')
    except Exception:
        pass
    if not mp3_path.lower().endswith(".mp3"):
        try:
            return read_audio_tags(mp3_path).get("cover")
        except Exception:
            return None
    return folder_cover(mp3_path)


def retag_mp3_in_place(mp3_path: str, source_url: str, user_metadata: dict, *,
                       eq_preset=None, mbc_preset=None, normalize=False,
                       normalize_i=-16.0, enhance_mode=None, trim_silence=False,
                       original=False):
    """
    Rewrite tags + cover on an existing library file without touching the audio
    (no re-download, no FFmpeg). Used by the library metadata editor. Every format in TAGGED_EXTS; others (AIFF,
    raw AAC, WMA) have no writer here and keep their tags.
    """
    fmt = os.path.splitext(mp3_path)[1].lstrip(".").lower()
    embed_metadata(
        mp3_path, output_format=fmt if fmt in TAGGED_EXTS else "mp3", source_url=source_url,
        eq_preset=eq_preset, mbc_preset=mbc_preset, normalize=normalize,
        normalize_i=normalize_i, enhance_mode=enhance_mode,
        trim_silence=trim_silence, original=original,
        user_metadata=user_metadata, replace=True,
    )


def reprocess_from_original(original_path: str, output_path: str, *, source_url: str,
                            effects: dict, user_metadata: dict,
                            progress_cb: Optional[callable] = None, fx=None) -> str:
    """
    Rebuild a processed MP3 from an archived original with a new effect set,
    then embed metadata. Writes to a temp file and atomically replaces
    output_path so a failed render never corrupts the library file.
    """
    eff = effects or {}
    user_metadata = dict(user_metadata or {})

    # The cover lives in the existing MP3, not the sidecar — carry it forward so
    # a reprocess doesn't strip album art. (Skipped if the caller supplies one.)
    if not (user_metadata.get('thumbnail_base64') or
            user_metadata.get('source_cover')) and os.path.exists(output_path):
        try:
            cover = read_audio_tags(output_path).get("cover")   # any format (ID3, FLAC pictures, MP4)
            if cover:
                user_metadata['source_cover'] = cover[0]
        except Exception as e:
            print(f"Warning: could not read existing cover for reprocess: {e}")

    start_time = eff.get('start_time')
    end_time = eff.get('end_time')
    src_duration = get_audio_duration(original_path)
    if start_time is not None or end_time is not None:
        clip_end = end_time if end_time is not None else (src_duration or 0)
        total_duration = max(0.0, clip_end - (start_time or 0)) or None
    else:
        total_duration = src_duration

    if fx is not None:
        # The new effect chain (fx_chain.Fx, the same one Import previews and saves with); the file keeps its format.
        ext = os.path.splitext(output_path)[1].lstrip('.').lower() or 'mp3'
        tmp_out = f"{output_path}.tmp.{ext}"
        process_audio(original_path, tmp_out, total_duration=total_duration, progress_cb=progress_cb,
                      start_time=start_time, end_time=end_time, trim_silence=eff.get('trim_silence', False),
                      silence_thresh=eff.get('silence_thresh', -40.0), output_format=ext, fx=fx)
        embed_metadata(tmp_out, output_format=ext, source_url=source_url, original=fx.original,
                       user_metadata=user_metadata, replace=True)
        os.replace(tmp_out, output_path)
        return output_path

    tmp_out = output_path + ".tmp.mp3"
    process_audio(
        original_path, tmp_out, total_duration=total_duration, progress_cb=progress_cb,
        start_time=start_time, end_time=end_time,
        eq_preset=eff.get('eq_preset'), mbc_preset=eff.get('mbc_preset'),
        enhance_mode=eff.get('enhance_mode'), enhance_intensity=eff.get('enhance_intensity', 1.5),
        normalize=eff.get('normalize', True), normalize_i=eff.get('normalize_i', -16.0),
        original=eff.get('original', False), trim_silence=eff.get('trim_silence', False),
        silence_thresh=eff.get('silence_thresh', -40.0),
    )
    orig = eff.get('original', False)
    embed_custom_metadata(
        tmp_out, source_url=source_url,
        eq_preset=None if orig else eff.get('eq_preset'),
        mbc_preset=None if orig else eff.get('mbc_preset'),
        normalize=False if orig else eff.get('normalize', True),
        normalize_i=eff.get('normalize_i', -16.0),
        enhance_mode=None if orig else eff.get('enhance_mode'),
        trim_silence=False if orig else eff.get('trim_silence', False),
        original=orig, user_metadata=user_metadata, replace=True,
    )
    os.replace(tmp_out, output_path)
    return output_path


def get_ffmpeg_stream_args(
    input_path: str,
    start_time: Optional[float] = None,
    end_time: Optional[float] = None,
    eq_preset: Optional[str] = None,
    mbc_preset: Optional[str] = None,
    enhance_mode: Optional[str] = None,
    enhance_intensity: float = 1.5,
    normalize: bool = True,
    normalize_i: float = -16.0,
    original: bool = False,
    trim_silence: bool = False,
    silence_thresh: float = -40.0
) -> list:
    """
    Generates FFmpeg arguments for streaming processed audio from a source file.
    Uses the SAME build_filter_chain() as the saved file, so the preview is an
    exact match for what gets downloaded. Optimized for fast browser buffering
    (no -re flag).
    """
    args = ['ffmpeg', '-y', '-i', input_path]

    filters = build_filter_chain(
        start_time=start_time,
        end_time=end_time,
        eq_preset=eq_preset,
        mbc_preset=mbc_preset,
        enhance_mode=enhance_mode,
        enhance_intensity=enhance_intensity,
        normalize=normalize,
        normalize_i=normalize_i,
        original=original,
        trim_silence=trim_silence,
        silence_thresh=silence_thresh,
    )
    if filters:
        args.extend(['-af', ",".join(filters)])

    # Output to stdout as MP3 for browser playback.
    args.extend(['-f', 'mp3', '-acodec', 'libmp3lame', '-ab', '320k', 'pipe:1'])
    return args
