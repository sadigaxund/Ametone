// Bars (owner, 2026-12-06): bars along the bottom, lows on the left, highs on the right, coloured by height; Mirrored
// runs lows to highs to lows, the highs meeting in the middle. One shared decibel scale (music.ts measureSpectrum),
// so neighbours never flatten into a box. Count 16-96, Height (how high the tallest may reach), Reaction.
import { measureSpectrum, spectrumState } from "../musicCore";
import { rgba, type LookDrawer } from "./common";

export function barsLook(opts: { mirrored: boolean; height: number }): LookDrawer {
  const st = spectrumState();
  return {
    draw({ x, w, h, dt, pal, amount: n, reaction }) {
      const mir = opts.mirrored, m = mir ? Math.ceil(n / 2) : n, gapX = w < 500 ? 2 : 3;
      const lv = measureSpectrum(st, m, dt, reaction);
      const y0 = h - 6, maxH = h * opts.height, bw = (w - gapX * (n - 1)) / n;
      if (bw <= 0 || maxH <= 0) return; // a window with no width yet (app start, the lock screen): nothing to draw
      const ramp = x.createLinearGradient(0, y0, 0, y0 - maxH);
      ramp.addColorStop(0, rgba(pal[2 % pal.length]!, 0.55));
      ramp.addColorStop(0.55, rgba(pal[0]!, 0.7));
      ramp.addColorStop(1, rgba(pal[1 % pal.length]!, 0.85));
      x.fillStyle = ramp;
      const r = Math.max(0, Math.min(3, bw / 2));
      for (let i = 0; i < n; i++) {
        const b = mir ? (i < m ? i : n - 1 - i) : i;
        const bh = Math.max(1.5, maxH * Math.min(1, lv[b] ?? 0));
        x.beginPath();
        x.roundRect(i * (bw + gapX), y0 - bh, bw, bh, [r, r, 0, 0]);
        x.fill();
      }
    },
  };
}
