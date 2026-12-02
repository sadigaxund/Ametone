"""
Guard for the preview playback rules: every effect must (1) render the same audio whether a mix is
rendered whole or in chunks with pre-roll, and (2) stay time-aligned with the original, so a blend
between two mixes never echoes.

    python backend/tests/fx_chunk_check.py <audio file> [effect ...]

Prints, per effect: the worst difference at chunk joins (dB below peak) and the time offset against
the dry mix (samples). Pass: joins <= -60 dB (Rubber Band: aligned within 2 samples after the
server's join alignment, checked separately) and offset == 0.
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from ametone.fx_chain import SR, Fx, ensure_impulses, graph, inputs_for, sofa_path  # noqa: E402

PRE_S, CHUNK_S, SECONDS = 5.0, 10.0, 20.0
CASES = {
    "dry": {},
    "eq": {"eq_preset": "Bass Boost", "eq_amount": 0.8, "bass": 3, "treble": 2},
    "eq_bands": {"eq_low": 6, "eq_lowmid": -3, "eq_mid": -4, "eq_presence": 5, "eq_high": 6},
    "eq_lofi": {"eq_low": -12, "eq_lowmid": -6, "eq_high": -12},
    "sub_air": {"sub": 0.6, "air": 0.5},
    "enhance": {"enhance_mode": "Warmth", "mbc_preset": "Punchy"},
    "denoise": {"denoise": True},
    "declick": {"declick": True},
    "deess": {"deess": True},
    "reverb": {"reverb": "hall", "reverb_wet": 0.45},
    "echo": {"echo_ms": 300, "echo_decay": 0.5},
    "distance": {"distance": 0.8},
    "width": {"width": 1.5, "balance": -0.3},
    "mono": {"width": 0},
    "crossfeed": {"crossfeed": True},
    "rotate": {"rotate_hz": 0.125},
    "hp3d": {"hp3d": True},
    "orbit": {"hp3d": True, "rotate_hz": 0.125},
    "speed": {"speed": 0.85},
    "tempo": {"tempo": 1.2},
    "key": {"key": 3},
    "loud": {"normalize": True},
}


def render(src, fx, start_m, n, pre_m, ir, sofa, gain):
    src_s = max(0.0, (start_m - pre_m) / SR * fx.eff)
    pre = start_m - int(round(src_s / fx.eff * SR))
    g = graph(fx, t0=src_s / fx.eff, gain_db=gain, ir=ir, sofa=sofa)
    g = g.replace("[out]", f",atrim=start_sample={pre}:end_sample={pre + n}[out]")
    cmd = ["ffmpeg", "-loglevel", "error", "-ss", f"{src_s:.9f}", "-i", src, *inputs_for(fx, ir),
           "-filter_complex", g, "-map", "[out]", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"]
    out = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(out, np.float32).reshape(-1, 2)


def offset(a, b, maxlag=2400):
    """k such that a[i+k] ~ b[i] (on the mono sum)."""
    a, b = a.sum(1), b.sum(1)
    n = 1 << int(np.ceil(np.log2(len(a) * 2)))
    x = np.fft.irfft(np.fft.rfft(a, n) * np.conj(np.fft.rfft(b, n)), n)
    x = np.concatenate([x[-maxlag:], x[: maxlag + 1]])
    return int(np.argmax(x)) - maxlag


def main():
    src_in = sys.argv[1]
    which = sys.argv[2:] or list(CASES)
    tmp = tempfile.mkdtemp(prefix="fxcheck-")
    src = os.path.join(tmp, "src.wav")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src_in, "-ac", "2", "-ar", str(SR), "-c:a", "pcm_f32le", src], check=True)
    ir, sofa = ensure_impulses(os.path.join(tmp, "ir")), sofa_path()
    n_total, C, P = int(SECONDS * SR), int(CHUNK_S * SR), int(PRE_S * SR)
    dry = None
    for name in which:
        fx = Fx.from_json(json.dumps(CASES[name]))
        if (fx.hp3d) and not sofa:
            print(f"{name:9s} skipped (no SOFA file; set AMETONE_SOFA)")
            continue
        gain = 0.0 if name == "loud" else None
        whole = render(src, fx, 0, n_total, 0, ir, sofa, gain)
        parts = np.concatenate([render(src, fx, c * C, C, P if c else 0, ir, sofa, gain) for c in range(n_total // C)])
        m = min(len(whole), len(parts))
        d = np.abs(whole[:m] - parts[:m])
        peak = max(np.abs(whole).max(), 1e-9)
        db = lambda x: 20 * np.log10(max(x, 1e-12) / peak)
        join = max(d[c * C - 2400: c * C + 2400].max() for c in range(1, n_total // C))
        if name == "dry":
            dry = whole
        off = "" if dry is None or fx.eff != 1.0 else f"offset vs dry {offset(whole[SR:6 * SR], dry[SR:6 * SR]):+d} smp"
        print(f"{name:9s} len {len(whole)}/{len(parts)}  max diff {db(d.max()):7.1f} dB  at joins {db(join):7.1f} dB  {off}")


if __name__ == "__main__":
    main()
