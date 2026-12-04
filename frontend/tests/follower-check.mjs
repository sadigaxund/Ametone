// Reacts To Music (features/backdrop/follower.ts) on a loudness envelope with known beats.
// Usage: node frontend/tests/follower-check.mjs <envelope.json> <beat period s> [first beat s]
//   envelope.json as GET /library/{id}/envelope answers ({hz, v, bands}). Needs Node 22.18+ (runs the .ts directly).
// Checks: one kick per beat, each landing within 60 ms of it, and no jitter between beats (a calm, falling curve).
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
  // Peaks: a local maximum clearly above its neighbourhood.
  const peaks = [];
  for (let i = 2; i < out.length - 2; i++) {
    const v = out[i][1];
    if (v > 0.25 && v >= out[i - 1][1] && v >= out[i + 1][1] && v > out[i - 2][1] + 0.02) peaks.push(out[i][0]);
  }
  const settled = peaks.filter((p) => p > 2); // after the follower has learnt the track
  const beats = Math.floor((end - 2 - first) / period);
  const off = settled.map((p) => { const k = Math.round((p + 0.05 - first) / period); return Math.abs(p + 0.05 - (first + k * period)); });
  ok(Math.abs(settled.length - beats) <= 1, `${name}: one kick per beat (${settled.length} kicks, ${beats} beats)`);
  ok(off.every((o) => o < 0.06), `${name}: kicks within 60 ms of the beat (worst ${Math.round(Math.max(...off) * 1000)} ms)`);
  // Between beats the value only falls (no flicker): count rises outside the 100 ms after each beat.
  let flicker = 0;
  for (let i = 1; i < out.length; i++) {
    const [t, v] = out[i];
    if (t < 2) continue;
    const since = ((t + 0.05 - first) % period + period) % period;
    if (since > 0.1 && since < period - 0.04 && v > out[i - 1][1] + 0.01) flicker++; // the kick itself may land a little early
  }
  ok(flicker === 0, `${name}: no flicker between beats (${flicker} rises)`);
}
console.log(results.every(Boolean) ? "ALL PASSED" : `${results.filter((x) => !x).length} FAILURES`);
process.exit(results.every(Boolean) ? 0 : 1);
