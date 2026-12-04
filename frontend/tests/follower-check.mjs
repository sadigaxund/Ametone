// Reacts To Music (features/backdrop/follower.ts) on a loudness envelope with known beats.
// Usage: node frontend/tests/follower-check.mjs <envelope.json> <beat period s> [first beat s]
//   envelope.json as GET /library/{id}/envelope answers ({hz, v, bands}). Needs Node 22.18+ (runs the .ts directly).
// Checks: one rise per beat, peaking within 60 ms of it (the page sees what plays); no jitter between beats; no jumps (a frame moves at most 0.08).
import { readFileSync } from "node:fs";
import { Follower } from "../src/features/backdrop/follower.ts";

const [file, periodArg, firstArg] = process.argv.slice(2);
const env = JSON.parse(readFileSync(file, "utf8"));
const period = Number(periodArg), first = Number(firstArg ?? 0);
const results = [];
const ok = (c, name) => { results.push(!!c); console.log((c ? "PASS " : "FAIL ") + name); };

for (const [name, curve] of [["whole", env.v], ["lows", env.bands?.low]]) {
  if (!curve) continue;
  const f = new Follower();
  const dt = 1 / 60, end = curve.length / env.hz;
  const out = [];
  for (let t = 0; t < end; t += dt) out.push([t, f.step(curve, env.hz, t, dt)]);
  // Peaks: the highest point within a third of a beat either side, clearly above the lowest one there.
  const peaks = [], win = Math.round(period / 3 / dt);
  for (let i = win; i < out.length - win; i++) {
    const near = out.slice(i - win, i + win + 1).map((o) => o[1]);
    if (out[i][1] === Math.max(...near) && out[i][1] - Math.min(...near) > 0.15) peaks.push(out[i][0]);
  }
  const settled = peaks.filter((p) => p > 2); // after the follower has learnt the track
  const beats = Math.floor((end - 2 - first) / period);
  const off = settled.map((p) => { const k = Math.round((p - first) / period); return Math.abs(p - (first + k * period)); });
  ok(Math.abs(settled.length - beats) <= 1, `${name}: one rise per beat (${settled.length} rises, ${beats} beats)`);
  ok(off.every((o) => o < 0.06), `${name}: peaks within 60 ms of the beat (worst ${Math.round(Math.max(...off) * 1000)} ms)`);
  // Between beats the value only falls (no flicker): count rises outside the 100 ms after each beat.
  let flicker = 0;
  for (let i = 1; i < out.length; i++) {
    const [t, v] = out[i];
    if (t < 2) continue;
    const since = ((t - first) % period + period) % period;
    if (since > 0.1 && since < period - 0.15 && v > out[i - 1][1] + 0.01) flicker++; // the rise starts a little early
  }
  ok(flicker === 0, `${name}: no flicker between beats (${flicker} rises)`);
  let jump = 0;
  for (let i = 1; i < out.length; i++) if (out[i][0] > 2) jump = Math.max(jump, Math.abs(out[i][1] - out[i - 1][1]));
  ok(jump <= 0.08, `${name}: no jumps (largest step per frame ${jump.toFixed(3)})`);
  const lows = settled.map((p) => out.find(([t]) => t > p + period * 0.6)?.[1] ?? 0), highs = settled.map((p) => out.find(([t]) => t >= p)[1]);
  const swing = highs.reduce((a, b) => a + b, 0) / highs.length - lows.reduce((a, b) => a + b, 0) / lows.length;
  ok(swing > 0.3, `${name}: a clear beat (peak minus trough ${swing.toFixed(2)})`);
}
console.log(results.every(Boolean) ? "ALL PASSED" : `${results.filter((x) => !x).length} FAILURES`);
process.exit(results.every(Boolean) ? 0 : 1);
