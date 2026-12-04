// How the backdrop follows the music (Reacts To Music), from a loudness curve sampled `hz` times a second (0-100).
// The way music visualisers do it (owner, 2026-12-04: kicks felt like a twitch): the loudness is read smoothly
// between samples, scaled against this track's own recent quiet and loud (automatic gain, so every song uses the
// whole range), its edges softened (no slamming into 0 or 1), and then followed by a spring: eased on the way up,
// slower on the way down, never a jump. Pure code: checked by frontend/tests/follower-check.mjs on a click track.

/** The curve at time t (seconds), read linearly between samples. */
export function sampleAt(curve: number[], hz: number, t: number): number {
  if (!curve.length) return 0;
  const x = Math.max(0, t * hz);
  const i = Math.floor(x);
  if (i >= curve.length - 1) return curve[curve.length - 1] ?? 0;
  const f = x - i;
  return (curve[i] ?? 0) * (1 - f) + (curve[i + 1] ?? 0) * f;
}

/** The spring lags the sound a little; reading ahead by that much makes them meet. */
const LEAD = 0.09;
const UP = 15; // spring rate rising (1/s): about 0.1 s to a beat's peak
const DOWN = 6; // falling: about a quarter second back down
const smooth = (a: number, b: number, v: number) => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

export class Follower {
  private lo = -1;
  private hi = -1;
  private x = 0;
  private vel = 0;

  /** Nothing plays: settle to rest along the same spring. */
  rest(dt: number) {
    return this.spring(0, dt);
  }

  /** The value now (0-1) at playback time t. */
  step(curve: number[], hz: number, t: number, dt: number) {
    const v = sampleAt(curve, hz, t + LEAD);
    // The track's range: the loud edge jumps up to a new peak and sinks slowly; the quiet edge the other way.
    if (this.lo < 0) { this.lo = v - 5; this.hi = v + 5; }
    this.hi = v > this.hi ? v : this.hi - (this.hi - v) * Math.min(1, dt * 0.15);
    this.lo = v < this.lo ? v : this.lo + (v - this.lo) * Math.min(1, dt * 0.15);
    const span = Math.max(12, this.hi - this.lo); // a flat stretch is not stretched into big movements
    const target = smooth(0.1, 0.95, (v - this.lo) / span);
    return this.spring(target, dt);
  }

  private spring(target: number, dt: number) {
    // Critically damped: reaches the target without overshoot; split into small steps for a steady result.
    const k = target > this.x ? UP : DOWN;
    const n = Math.max(1, Math.ceil(dt / 0.004));
    for (let i = 0; i < n; i++) {
      const h = dt / n;
      this.vel += (k * k * (target - this.x) - 2 * k * this.vel) * h;
      this.x += this.vel * h;
    }
    return (this.x = Math.max(0, Math.min(1, this.x)));
  }
}
