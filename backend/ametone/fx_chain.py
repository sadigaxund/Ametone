"""
Effect parameters and the ffmpeg filter graph they produce.

One graph builder for preview chunks and for export, so what you hear is what you save
(AGENTS.md "Preview playback rules"). Every stage either has no memory or forgets its
past within the pre-roll a chunk renders first (preview_chunks.PRE_S), and anything that
moves over time takes the absolute mix time `t0` of the render start, so chunks rendered
separately join without a seam.

Mix time vs song time: a mix plays `eff = speed * tempo` song seconds per second.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
import wave
from dataclasses import asdict, dataclass, fields

from . import legacy
from typing import Optional

from .downloader import EQ_PRESETS, MBC_PRESETS, build_enhance_filter

SR = 48000
REVERBS = {"room": (0.7, 0.35), "plate": (1.6, 0.05), "hall": (2.8, 0.55)}   # length s, smoothing
SOFA_PATHS = ("/usr/share/libmysofa/default.sofa", "/usr/share/libmysofa/MIT_KEMAR_normal_pinna.sofa")
LIMIT_TP = 0.841   # -1.5 dBFS true-peak ceiling (the old loudnorm used TP=-1.5)
# The Tone tab's five EQ bands: field, centre Hz, width in octaves. An EQ profile is a gain per band.
EQ_BANDS = (("eq_low", 60, 1.2), ("eq_lowmid", 250, 1.0), ("eq_mid", 1000, 1.0), ("eq_presence", 3000, 1.0), ("eq_high", 12000, 1.2))


@dataclass
class Fx:
    """Every effect setting. Defaults mean "off"; only non-defaults enter the mix key."""
    original: bool = False
    # Tone: five EQ bands in dB (the UI). eq_preset/eq_amount/bass/mid/treble are the older model, still
    # rendered as before so saved effect sets from earlier versions sound the same.
    eq_low: float = 0.0
    eq_lowmid: float = 0.0
    eq_mid: float = 0.0
    eq_presence: float = 0.0
    eq_high: float = 0.0
    eq_preset: str = ""
    eq_amount: float = 1.0
    bass: float = 0.0
    mid: float = 0.0
    treble: float = 0.0
    sub: float = 0.0
    air: float = 0.0
    # Enhance
    mbc_preset: str = ""
    enhance_mode: str = ""
    enhance_intensity: float = 1.5
    denoise: bool = False
    declick: bool = False
    deess: bool = False
    # Space
    reverb: str = ""
    reverb_wet: float = 0.3
    echo_ms: float = 0.0
    echo_decay: float = 0.4
    distance: float = 0.0
    width: float = 1.0
    rotate_hz: float = 0.0
    hp3d: bool = False
    crossfeed: bool = False
    # Speed
    speed: float = 1.0
    tempo: float = 1.0
    key: float = 0.0
    # Output
    balance: float = 0.0
    normalize: bool = True
    normalize_i: float = -16.0
    # Serve-time only (gain envelopes in mix time; never part of the render key)
    fade_in: float = 0.0
    fade_out: float = 0.0

    SERVE_ONLY = ("fade_in", "fade_out")

    @classmethod
    def from_json(cls, raw: Optional[str]) -> "Fx":
        data = json.loads(raw) if raw else {}
        known = {f.name: f.type for f in fields(cls)}
        kw = {}
        for k, v in data.items():
            if k not in known or v is None:
                continue
            default = getattr(cls, k)
            kw[k] = type(default)(v) if not isinstance(default, bool) else bool(v)
        fx = cls(**kw)
        fx._clamp()
        return fx

    def _clamp(self):
        c = lambda v, lo, hi: min(hi, max(lo, v))
        self.eq_amount = c(self.eq_amount, 0, 1.5)
        for k in ("bass", "mid", "treble", *(b[0] for b in EQ_BANDS)):
            setattr(self, k, c(getattr(self, k), -12, 12))
        self.sub, self.air, self.distance = c(self.sub, 0, 1), c(self.air, 0, 1), c(self.distance, 0, 1)
        self.reverb = self.reverb.lower() if self.reverb.lower() in REVERBS else ""
        self.reverb_wet = c(self.reverb_wet, 0, 1)
        self.echo_ms, self.echo_decay = c(self.echo_ms, 0, 800), c(self.echo_decay, 0, 0.8)
        self.width, self.rotate_hz = c(self.width, 0, 2), c(self.rotate_hz, 0, 0.5)
        self.speed, self.tempo, self.key = c(self.speed, 0.5, 1.5), c(self.tempo, 0.5, 1.5), c(self.key, -12, 12)
        self.balance = c(self.balance, -1, 1)
        self.fade_in, self.fade_out = c(self.fade_in, 0, 30), c(self.fade_out, 0, 30)
        if self.eq_preset not in EQ_PRESETS:
            self.eq_preset = ""
        if self.mbc_preset not in MBC_PRESETS:
            self.mbc_preset = ""

    @property
    def eff(self) -> float:
        """Song seconds per mix second."""
        return 1.0 if self.original else self.speed * self.tempo

    def render_dict(self) -> dict:
        """Non-default render settings (the mix identity)."""
        d, base = asdict(self), asdict(Fx())
        return {k: v for k, v in sorted(d.items()) if k not in self.SERVE_ONLY and v != base[k]}

    def key_hash(self) -> str:
        return hashlib.md5(json.dumps(self.render_dict(), sort_keys=True).encode()).hexdigest()[:12]

    @property
    def uses_rubberband(self) -> bool:
        return not self.original and (self.tempo != 1.0 or self.key != 0.0)


def sofa_path() -> Optional[str]:
    env = legacy.env("SOFA")
    for p in ((env,) if env else ()) + SOFA_PATHS:
        if p and os.path.exists(p):
            return p
    return None


def ensure_impulses(ir_dir: str) -> dict:
    """Deterministic reverb impulse responses (seeded noise, exponential decay), written once."""
    import random
    os.makedirs(ir_dir, exist_ok=True)
    out = {}
    for name, (length, smooth) in REVERBS.items():
        path = os.path.join(ir_dir, f"ir_{name}_v1.wav")
        out[name] = path
        if os.path.exists(path):
            continue
        # A fixed seed, not the app name: changing it would change how saved effects sound.
        rng = random.Random(f"youtify-{name}")
        n = int(length * SR)
        chans = []
        for _ in range(2):
            y, d = 0.0, []
            for i in range(n):
                y = y * smooth + rng.uniform(-1, 1) * (1 - smooth)
                d.append(y * math.exp(-6.9 * i / n))
            chans.append(d)
        peak = max(max(abs(x) for x in ch) for ch in chans) or 1.0
        frames = bytearray()
        for i in range(n):
            for ch in chans:
                frames += int(max(-1, min(1, ch[i] / peak * 0.9)) * 32767).to_bytes(2, "little", signed=True)
        tmp = path + ".tmp"
        with wave.open(tmp, "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(bytes(frames))
        os.replace(tmp, path)
    return out


def _scaled_eq(preset: str, amount: float) -> Optional[str]:
    if not preset or amount <= 0:
        return None
    chain = EQ_PRESETS[preset]
    if amount == 1.0:
        return chain
    return re.sub(r"(equalizer=[^,]*?:g=)(-?[\d.]+)", lambda m: f"{m.group(1)}{float(m.group(2)) * amount:g}", chain)


def _orbit(hz: float, t0: float) -> str:
    """Mono source carried around the head on 8 virtual speakers (sofalizer renders them binaurally)."""
    order = [("FL", 45), ("FR", 315), ("FC", 0), ("BL", 135), ("BR", 225), ("BC", 180), ("SL", 90), ("SR", 270)]
    th = f"(2*PI*{hz:.6f}*(t+{t0:.6f}))"
    exprs = "|".join(f"val(0)*pow(max(0\\,cos({th}-{math.radians(a):.6f}))\\,2)" for _, a in order)
    speakers = "|".join(f"{n} {a} 0" for n, a in order)
    return (f"pan=mono|c0=0.5*c0+0.5*c1,aeval=exprs='{exprs}':channel_layout=octagonal,aformat=channel_layouts=octagonal,"
            f"sofalizer=sofa={{SOFA}}:type=freq:speakers='{speakers}':gain=3,aresample={SR}")


def graph(fx: Fx, t0: float = 0.0, gain_db: Optional[float] = None, pre: Optional[list] = None,
          ir: Optional[dict] = None, sofa: Optional[str] = None) -> str:
    """
    The -filter_complex for one render. Input [0:a] is the 48 kHz source; a reverb adds [1:a] (its impulse).
    `t0` = mix time (s) at the first output sample, for effects that move over time.
    `gain_db` = fixed loudness gain (None: no loudness stage). `pre` = filters before everything (export range/trim).
    Output label [out].
    """
    f: list = list(pre or [])
    if not fx.original:
        if fx.denoise:
            f.append("afftdn=nr=12:nf=-50")
        if fx.declick:
            f.append("adeclick")
        if fx.uses_rubberband:
            f.append(f"rubberband=tempo={fx.tempo:.4f}:pitch={2 ** (fx.key / 12):.6f}")
        if fx.speed != 1.0:
            f.append(f"asetrate={SR}*{fx.speed:.4f},aresample={SR}")
        eq = _scaled_eq(fx.eq_preset, fx.eq_amount)
        if eq:
            f.append(eq)
        if fx.bass:
            f.append(f"bass=f=120:g={fx.bass:g}")
        if fx.mid:
            f.append(f"equalizer=f=1000:t=q:w=0.7:g={fx.mid:g}")
        if fx.treble:
            f.append(f"treble=f=8000:g={fx.treble:g}")
        for name, hz, octaves in EQ_BANDS:
            g = getattr(fx, name)
            if g:
                f.append(f"equalizer=f={hz}:width_type=o:w={octaves:g}:g={g:g}")
        if fx.sub:
            f.append(f"virtualbass=cutoff=110:strength={0.5 + 2.5 * fx.sub:.2f}")
        if fx.air:
            f.append(f"aexciter=amount={2 * fx.air:.2f}:freq=6000")
        if fx.mbc_preset:
            f.append(MBC_PRESETS[fx.mbc_preset])
        enh = build_enhance_filter(fx.enhance_mode or None, fx.enhance_intensity)
        if enh:
            f.append(enh)
        if fx.deess:
            f.append("deesser=i=0.3")
        if fx.distance:
            f.append(f"lowpass=f={20000 * (400 / 20000) ** fx.distance:.0f}")
        if fx.echo_ms:
            d, r = fx.echo_ms, fx.echo_decay
            f.append(f"aecho=0.8:0.8:{d:g}|{2 * d:g}|{3 * d:g}:{r:.3f}|{r * r:.3f}|{r ** 3:.3f}")
        if fx.width != 1.0:
            f.append(f"extrastereo=m={fx.width:.2f}")
        if fx.balance:
            gl, gr = min(1.0, 1 - fx.balance), min(1.0, 1 + fx.balance)
            f.append(f"pan=stereo|c0={gl:.3f}*c0|c1={gr:.3f}*c1")
        if fx.crossfeed:
            f.append("bs2b=profile=default")
        if fx.hp3d and sofa:
            f.append(_orbit(fx.rotate_hz, t0).replace("{SOFA}", sofa) if fx.rotate_hz
                     else f"sofalizer=sofa={sofa}:type=freq:gain=3,aresample={SR}")
        elif fx.rotate_hz:
            off = (t0 * fx.rotate_hz) % 1.0
            f.append(f"apulsator=mode=sine:hz={fx.rotate_hz:.4f}:amount=0.9:offset_l={off:.6f}:offset_r={(off + 0.5) % 1.0:.6f}")
    chain = ",".join(f) or "anull"
    g = f"[0:a]{chain}[fx]"
    last = "fx"
    if not fx.original and fx.reverb and fx.reverb_wet > 0 and ir:
        w = fx.reverb_wet
        # The dry signal bypasses afir (afir delays what passes through it), so the mix stays sample-aligned.
        # afir's own `dry`/`wet` are its input/output gains (dry=0 silences the reverb), so both stay at 1.
        # irnorm=2 scales the impulse to unit energy: the reverb comes out near the music's own level
        # (the default normalisation leaves it about 40 dB down, i.e. inaudible).
        g += (f";[{last}]aformat=channel_layouts=stereo,asplit=2[dry][wsrc];[wsrc][1:a]afir=irnorm=2[wet];"
              f"[dry][wet]amix=inputs=2:weights={1 - 0.5 * w:.3f} {0.6 * w:.3f}:normalize=0[rv]")
        last = "rv"
    tail = "aformat=channel_layouts=stereo"
    limiter = f"alimiter=limit={LIMIT_TP}:attack=5:release=50:level=disabled:latency=1"
    if gain_db is not None:
        tail += f",volume={gain_db:.2f}dB,{limiter}"
    elif not fx.original:
        # Loudness off: a safety limiter only. It leaves audio under the ceiling untouched and stops boosts from
        # clipping (Bass Boost 150% + bass +12 dB peaked at +14.7 dBFS without it).
        tail += f",{limiter}"
    return g + f";[{last}]{tail}[out]"


def inputs_for(fx: Fx, ir: Optional[dict]) -> list:
    """Extra ffmpeg -i inputs the graph needs (after the source)."""
    if not fx.original and fx.reverb and fx.reverb_wet > 0 and ir:
        return ["-i", ir[fx.reverb]]
    return []
