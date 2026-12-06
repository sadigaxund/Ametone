// Fireflies (the owner's name, 2026-12-06; built as Fog's "Wander"): soft lights roam the whole screen, each at its own speed, so they part and meet;
// faster when loud. Each cloud belongs to a band (lows, mids, highs) and blooms on its hits. Each fades out along a
// smooth bell curve (16 steps), so there is no ring around its middle. 3 or 6 clouds.
import { band3, music } from "../musicCore";
import { rgba, type LookDrawer } from "./common";

const BELL = Array.from({ length: 16 }, (_, i) => {
  const s = i / 15;
  return [s, Math.exp(-4 * s * s) * (1 - s * s)] as const;
});

export function firefliesLook(): LookDrawer {
  let T = 0;
  return {
    draw({ x, w, h, dt, pal, amount: n, reaction }) {
      const B = band3(reaction), J = [music.jolt.low, music.jolt.mid, music.jolt.high].map((v) => v * reaction);
      T += dt * (1 + Math.min(1, music.energy * reaction * 1.6) * 1.5);
      x.globalCompositeOperation = "lighter";
      for (let c = 0; c < n; c++) {
        const k = c % 3, b = B[k]!, jj = J[k]!;
        const cx = w * (0.5 + 0.34 * Math.sin(T * (0.09 + 0.031 * c) + c * 2.1));
        const cy = h * (0.5 + 0.28 * Math.sin(T * (0.13 + 0.023 * c) + c * 1.3 + 1));
        const r = Math.min(w, h) * (n > 3 ? 0.36 : 0.48) * (1 + b * 0.3 + jj * 0.15);
        const a = (0.17 + b * 0.34 + jj * 0.26) * (n > 3 ? 0.75 : 1);
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
        for (const [s, m] of BELL) g.addColorStop(s, rgba(pal[k % pal.length]!, a * m));
        x.fillStyle = g;
        x.beginPath();
        x.ellipse(cx, cy, r * 1.25, r, 0, 0, Math.PI * 2);
        x.fill();
      }
      x.globalCompositeOperation = "source-over";
    },
  };
}
