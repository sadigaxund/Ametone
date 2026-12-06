// Beams (owner renamed Motes, 2026-12-06; the id stays "motes"): beams (1-3) and their dust. Each kick throws a burst of bigger sparkles (6 to 20, more with stronger bass),
// each hat a few small ones; the mids stir the dust, the lows and kicks speed it up, the loudness sets how far down
// the light reaches, the lows widen the beams both ways, and the beams sway once per 16 beats.
import { band3, music } from "../musicCore";
import { noise2, rgba, type LookDrawer } from "./common";

interface Mote { x: number; y: number; s: number; v: number; p: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; s: number }
interface Beam { cx: number; ang: number; w: number; cos: number; sin: number }

export function motesLook(): LookDrawer {
  let motes: Mote[] = [], sparks: Spark[] = [], beams: Beam[] = [], size = "";
  const burst = (n: number, h: number, spread: number, speed: number, up: number, y0: number, yr: number, s0: number, sr: number) => {
    if (!beams.length) return;
    for (let i = 0; i < n; i++) {
      const b = beams[(Math.random() * beams.length) | 0]!, a = Math.random() * 6.283, sp = speed * (0.35 + Math.random() * 0.65);
      sparks.push({ x: b.cx + (Math.random() - 0.5) * b.w * spread, y: h * (y0 + Math.random() * yr), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - up, life: 1, s: Math.random() * sr + s0 });
    }
    if (sparks.length > 260) sparks.splice(0, sparks.length - 260);
  };
  return {
    reset() {
      sparks = [];
    },
    hit(k, { h, reaction }) {
      if (k === "low") burst(Math.round(6 + 14 * band3(reaction)[0]), h, 1, 260, 40, 0.35, 0.55, 1.3, 1.4);
      else if (k === "high") burst(6, h, 1.4, 115, 30, 0.15, 0.7, 0.8, 1.2);
    },
    draw({ x, w, h, t, dt, pal, bg, amount: n, reaction }) {
      if (`${w}x${h}` !== size) {
        size = `${w}x${h}`;
        motes = Array.from({ length: Math.min(320, Math.round((w * h) / 2400)) }, () => ({ x: Math.random() * w, y: Math.random() * h, s: Math.random() * 1.3 + 0.4, v: Math.random() * 0.6 + 0.4, p: Math.random() * 6 }));
      }
      const [lo, mi, hi] = band3(reaction), jl = music.jolt.low * reaction, en = music.energy * reaction;
      const reach = 0.35 + 0.65 * Math.min(1, en * 1.6), bright = (0.13 + 0.17 * lo + 0.12 * jl) * (n > 1 ? 0.8 : 1);
      beams = Array.from({ length: n }, (_, c) => {
        const sway = music.playing && music.bpm ? Math.sin((music.beats / 16 + c / n) * Math.PI * 2) : Math.sin(t * 0.06 + c * 2);
        const ang = sway * 0.3;
        return { cx: w * ((c + 0.5) / n + sway * (0.16 / Math.sqrt(n))), ang, w: ((Math.max(w, h * 0.8) * 0.075) / Math.sqrt(n)) /* an upright phone: wide enough to read as a beam, not a line */ * (1 + lo * 0.7 + jl * 0.45), cos: Math.cos(ang), sin: Math.sin(ang) };
      });
      beams.forEach((b, i) => {
        x.save();
        x.translate(b.cx, -h * 0.08);
        x.rotate(b.ang);
        const across = x.createLinearGradient(-b.w, 0, b.w, 0);
        for (const [s, m] of [[0, 0], [0.25, 0.35], [0.5, 1], [0.75, 0.35], [1, 0]] as const) across.addColorStop(s, rgba(pal[i % pal.length]!, bright * m));
        x.globalCompositeOperation = "lighter";
        x.fillStyle = across;
        x.fillRect(-b.w, 0, b.w * 2, h * 1.3);
        x.restore();
      });
      // The light fades with distance from the top; louder reaches further (the ground colour painted over the beams).
      const down = x.createLinearGradient(0, 0, 0, h * 1.15);
      down.addColorStop(0, rgba(bg, 0));
      down.addColorStop(Math.min(0.98, reach), rgba(bg, 0));
      down.addColorStop(1, rgba(bg, 1));
      x.globalCompositeOperation = "source-over";
      x.fillStyle = down;
      x.fillRect(0, 0, w, h);
      const speed = 14 * (1 + lo * 1.2 + jl * 3), chaos = 0.4 + mi * 2.2;
      for (const m of motes) {
        const f = noise2(m.x * 0.006 + t * 0.05, m.y * 0.006 - t * 0.04) * Math.PI * chaos;
        m.x += Math.cos(f) * speed * 0.6 * m.v * dt;
        m.y += (Math.sin(f) * 0.6 - 1) * speed * m.v * dt;
        if (m.y < -4) {
          m.y = h + 4;
          m.x = Math.random() * w;
        }
        if (m.x < -4) m.x = w + 4;
        if (m.x > w + 4) m.x = -4;
        let inBeam = 0;
        for (const b of beams) inBeam = Math.max(inBeam, Math.max(0, 1 - Math.abs((m.x - b.cx) * b.cos + (m.y + h * 0.08) * b.sin) / b.w));
        inBeam *= m.y / h < reach + 0.1 ? 1 : 0.35;
        const tw = 0.75 + 0.25 * Math.sin(t * 3 + m.p) + hi * 0.5 * Math.sin(t * 17 + m.p * 3);
        x.fillStyle = `rgba(215,232,255,${((0.05 + 0.5 * inBeam) * tw).toFixed(3)})`;
        x.beginPath();
        x.arc(m.x, m.y, m.s, 0, 6.283);
        x.fill();
      }
      for (const s of sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.exp(-dt * 3);
        s.vy *= Math.exp(-dt * 3);
        s.life -= dt * 1.6;
        if (s.life <= 0) continue;
        x.fillStyle = rgba([235, 245, 255], s.life * 0.85 * Math.max(0.3, reaction));
        x.beginPath();
        x.arc(s.x, s.y, s.s * s.life, 0, 6.283);
        x.fill();
      }
      sparks = sparks.filter((s) => s.life > 0);
    },
  };
}
