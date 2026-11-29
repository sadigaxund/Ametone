// One lane = one mix playing through its own GainNode on the shared AudioContext (see player.ts).
import type { Mix, SegmentStore } from "./segments";

const PREFETCH = 8; // seconds of segments requested ahead of what is scheduled

export interface Lane {
  mix: Mix;
  /** AudioContext time of mix time 0. */
  base: number;
  /** Next mix second to schedule. */
  nextM: number;
  gain: GainNode;
  /** The gain's one linear ramp (from, to, start time, end time), so its value at any time is known. */
  ramp: [number, number, number, number];
  sources: AudioBufferSourceNode[];
  dead: boolean;
}

/** The lane's gain at AudioContext time `t`. */
function gainAt(l: Lane, t: number): number {
  const [g0, g1, t0, t1] = l.ramp;
  if (t <= t0) return g0;
  if (t >= t1) return g1;
  return g0 + ((g1 - g0) * (t - t0)) / (t1 - t0);
}

/** A lane playing `mix` from song second `p` at AudioContext time `t`, its gain ramping 0 -> 1 over `fade`. */
export function openLane(ctx: AudioContext, out: AudioNode, mix: Mix, p: number, t: number, fade: number): Lane {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(1, t + fade);
  gain.connect(out);
  const m = p / mix.info.eff;
  return { mix, base: t - m, nextM: m, gain, ramp: [0, 1, t, t + fade], sources: [], dead: false };
}

/** Ramp a lane from its current gain to 0 over `fade` starting at `at`, then stop it. `done` runs once it is silent. */
export function closeLane(ctx: AudioContext, l: Lane, at: number, fade: number, done: () => void) {
  if (l.dead) return;
  l.dead = true;
  const g = l.gain.gain;
  // Pin the value at `at` explicitly: a ramp otherwise starts from the PREVIOUS event, which may be seconds ago,
  // and the old mix would drop to near silence at once instead of fading from the switch point.
  const v = gainAt(l, at);
  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(at);
  else g.cancelScheduledValues(at);
  g.setValueAtTime(v, at);
  g.linearRampToValueAtTime(0, at + fade);
  l.ramp = [v, 0, at, at + fade];
  for (const s of l.sources) {
    try {
      s.stop(at + fade + 0.01);
    } catch {
      /* not started */
    }
  }
  setTimeout(() => {
    l.gain.disconnect();
    done();
  }, (at - ctx.currentTime + fade) * 1000 + 300);
}

/**
 * Schedule a lane's decoded segments up to `horizon` (AudioContext time) and request the next ones. Stops at
 * the range `end` (song seconds). Returns "late" when the next segment is due now but not here yet.
 */
export function fillLane(
  ctx: AudioContext, lane: Lane, store: SegmentStore, horizon: number, end: number,
  onHeard: ((from: number, to: number, mixId: string) => void) | null,
): "ok" | "late" | "waiting" {
  const { mix } = lane;
  const seg = mix.info.segment_seconds;
  const limit = Math.min(mix.info.seconds, end / mix.info.eff + 0.05);
  for (let m = lane.nextM; m < Math.min(limit, lane.nextM + PREFETCH); m += seg) void store.request(mix, Math.floor(m / seg + 1e-9));
  let result: "ok" | "late" | "waiting" = "ok";
  while (lane.nextM < limit - 1e-6 && lane.base + lane.nextM < horizon) {
    const i = Math.floor(lane.nextM / seg + 1e-9);
    const buf = store.get(mix, i);
    const due = lane.base + lane.nextM;
    if (!buf) {
      result = due < ctx.currentTime + 0.03 ? "late" : "waiting";
      break;
    }
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.connect(lane.gain);
    // Never start late at the wrong spot: skip what is already past so the audio stays on its time.
    const late = Math.max(0, ctx.currentTime - due);
    s.start(due + late, lane.nextM - i * seg + late);
    lane.sources.push(s);
    const to = Math.min((i + 1) * seg, i * seg + buf.duration);
    onHeard?.(lane.nextM * mix.info.eff, to * mix.info.eff, mix.id);
    lane.nextM = to;
  }
  if (lane.sources.length > 8) lane.sources.splice(0, lane.sources.length - 8);
  return result;
}
