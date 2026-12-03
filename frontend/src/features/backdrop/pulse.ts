import { serverFetch } from "@/api/server";
import { GUEST, guestPath } from "@/app/guest";
// "Breathes with the music": the playing track's loudness envelope (GET /library/{id}/envelope), read at the
// player's position. Never touches the audio itself. 0 when nothing plays or the envelope is missing.
import { getAudio } from "@/features/player/engine";
import { usePlayer } from "@/stores/playerStore";

interface Envelope {
  hz: number;
  v: number[];
  /** Lows (< 200 Hz), mids, highs (> 2 kHz), each 0-100 relative to its own loud parts (servers since 2026-12-04). */
  bands?: { low: number[]; mid: number[]; high: number[] };
}

const envelopes = new Map<string, Promise<Envelope | null>>();

function envelope(id: number, updatedAt: string): Promise<Envelope | null> {
  const key = `${id}@${updatedAt}`;
  let p = envelopes.get(key);
  if (!p) {
    p = serverFetch(`${GUEST ? guestPath(`/api/envelope/${id}`) : `/library/${id}/envelope`}?v=${encodeURIComponent(updatedAt || "")}`)
      .then((r) => (r.ok ? (r.json() as Promise<Envelope>) : null))
      .catch(() => null);
    envelopes.set(key, p);
    if (envelopes.size > 20) envelopes.delete(envelopes.keys().next().value!);
  }
  return p;
}

let current: { key: string; env: Envelope | null } = { key: "", env: null };

/** One curve's follower: how far the music is above its recent average, rising fast and settling slowly. */
class Follower {
  private slow = 60;
  level = 0;
  rest(dt: number) {
    return (this.level = Math.max(0, this.level - dt * 2));
  }
  step(v: number, dt: number) {
    this.slow += (v - this.slow) * Math.min(1, dt * 0.8);
    const target = Math.max(0, Math.min(1, (v - this.slow) / 30 + (v > 80 ? 0.15 : 0)));
    this.level += (target - this.level) * Math.min(1, dt * (target > this.level ? 18 : 4));
    return this.level;
  }
}

const whole = new Follower();
const bands = [new Follower(), new Follower(), new Follower()];

/** The playing track's envelope (fetched once per track version), or null while nothing plays or it is missing. */
function playingEnvelope(): Envelope | null {
  const { track, playing } = usePlayer.getState();
  if (!track || !playing) return null;
  const key = `${track.id}@${track.updated_at}`;
  if (current.key !== key) {
    current = { key, env: null };
    void envelope(track.id, track.updated_at).then((env) => {
      if (current.key === key) current.env = env;
    });
  }
  return current.env;
}

const at = (env: Envelope, curve: number[]) => curve[Math.min(curve.length - 1, Math.floor(getAudio().currentTime * env.hz))] ?? 0;

/** The pulse now, 0-1 (Reacts To Music: Gently). */
export function pulseNow(dt: number): number {
  const env = playingEnvelope();
  return env?.v.length ? whole.step(at(env, env.v), dt) : whole.rest(dt);
}

/** Lows, mids and highs now, each 0-1 (Reacts To Music: Bands). Falls back to the whole pulse on all three when
 * the server gives no bands (older servers). */
export function bandsNow(dt: number): [number, number, number] {
  const env = playingEnvelope();
  if (!env?.v.length) return [bands[0]!.rest(dt), bands[1]!.rest(dt), bands[2]!.rest(dt)];
  if (!env.bands) {
    const p = whole.step(at(env, env.v), dt);
    return [p, p, p];
  }
  const b = env.bands;
  return [bands[0]!.step(at(env, b.low), dt), bands[1]!.step(at(env, b.mid), dt), bands[2]!.step(at(env, b.high), dt)];
}
