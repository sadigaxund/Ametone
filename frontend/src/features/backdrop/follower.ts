// How the backdrop follows the music (Reacts To Music), from a loudness curve sampled `hz` times a second (0-100).
// Two parts: a calm level (how far the music is above its recent average) and a kick on each sharp rise (a beat or a
// hit), which fades over about a quarter second. The curve is read between its samples, never stepped. Pure code:
// checked by frontend/tests/follower-check.mjs on a click track.

/** The curve at time t (seconds), read linearly between samples. */
export function sampleAt(curve: number[], hz: number, t: number): number {
  if (!curve.length) return 0;
  const x = Math.max(0, t * hz);
  const i = Math.floor(x);
  if (i >= curve.length - 1) return curve[curve.length - 1] ?? 0;
  const f = x - i;
  return (curve[i] ?? 0) * (1 - f) + (curve[i + 1] ?? 0) * f;
}

/** The visuals land with the sound a little late; reading slightly ahead makes them meet. */
const LEAD = 0.05;
const KICK_GAP = 0.18; // seconds between two kicks at least (no flutter on rolls)
const KICK_FADE = 0.25; // seconds for a kick to fade to a third

export class Follower {
  private slow = -1;
  private heard = 0; // seconds of this track followed so far
  private level = 0;
  private kick = 0;
  private lastKick = -1;
  private lastT = -1;
  private change = 2; // typical frame-to-frame change in this track (rises and falls), learnt as it plays

  /** Nothing plays: settle to rest. */
  rest(dt: number) {
    this.level = Math.max(0, this.level - dt * 1.5);
    this.kick *= Math.exp(-dt / KICK_FADE);
    return this.level * 0.5 + this.kick * 0.7;
  }

  /** The value now (0-1) at playback time t. */
  step(curve: number[], hz: number, t: number, dt: number) {
    const now = t + LEAD;
    if (Math.abs(t - this.lastT) > 0.5) this.lastKick = -1; // a seek: no kick from the jump itself
    if (t < this.lastT - 0.5 || t < 0.2) this.heard = Math.min(this.heard, 1);
    this.lastT = t;
    const v = sampleAt(curve, hz, now);
    // The level: the last second's average against the last half minute's, so it follows sections (a quiet verse,
    // a loud chorus), not each beat; it moves smoothly both ways.
    let avg = 0;
    for (let k = 0; k < 10; k++) avg += sampleAt(curve, hz, now - k * 0.1) / 10;
    // Learnt fast at first (a track's opening says little), then over about half a minute.
    this.heard += dt;
    this.slow = this.slow < 0 ? avg : this.slow + (avg - this.slow) * Math.min(1, dt / Math.min(30, 1 + this.heard));
    const target = Math.max(0, Math.min(1, (avg - this.slow) / 25 + 0.3));
    this.level += (target - this.level) * Math.min(1, dt * 1.5);
    // A rise over the last 80 ms, compared with how much this track's loudness usually moves.
    const rise = v - sampleAt(curve, hz, now - 0.08);
    this.change += (Math.abs(rise) - this.change) * Math.min(1, dt * 0.2);
    this.kick *= Math.exp(-dt / KICK_FADE);
    if (this.lastKick >= 0 && now - this.lastKick < KICK_GAP) return this.value();
    if (rise > Math.max(4, this.change * 3)) {
      this.kick = Math.max(this.kick, Math.min(1, rise / Math.max(8, this.change * 8)));
      this.lastKick = now;
    }
    return this.value();
  }

  private value() {
    return Math.max(0, Math.min(1, this.level * 0.5 + this.kick * 0.7));
  }
}
