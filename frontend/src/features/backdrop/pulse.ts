import { serverFetch } from "@/api/server";
import { GUEST, guestPath } from "@/app/guest";
// "Breathes with the music": the playing track's loudness envelope (GET /library/{id}/envelope), read at the
// player's position. Never touches the audio itself. 0 when nothing plays or the envelope is missing.
import { getAudio } from "@/features/player/engine";
import { usePlayer } from "@/stores/playerStore";

interface Envelope {
  hz: number;
  v: number[];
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
let slow = 60;
let level = 0;

/** The pulse now, 0-1: how far the music is above its recent average, rising fast and settling slowly. */
export function pulseNow(dtSeconds: number): number {
  const { track, playing } = usePlayer.getState();
  if (!track || !playing) return (level = Math.max(0, level - dtSeconds * 2));
  const key = `${track.id}@${track.updated_at}`;
  if (current.key !== key) {
    current = { key, env: null };
    void envelope(track.id, track.updated_at).then((env) => {
      if (current.key === key) current.env = env;
    });
  }
  const env = current.env;
  if (!env?.v.length) return (level = Math.max(0, level - dtSeconds * 2));
  const v = env.v[Math.min(env.v.length - 1, Math.floor(getAudio().currentTime * env.hz))] ?? 0;
  slow += (v - slow) * Math.min(1, dtSeconds * 0.8);
  const target = Math.max(0, Math.min(1, (v - slow) / 30 + (v > 80 ? 0.15 : 0)));
  level += (target - level) * Math.min(1, dtSeconds * (target > level ? 18 : 4));
  return level;
}
