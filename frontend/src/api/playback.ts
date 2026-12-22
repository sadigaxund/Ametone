import { serverFetch } from "./server";
import { apiGet, apiPost } from "./client";

/** Shared playback across devices; the server's view, as every device sees it. */
export interface SharedDevice { id: string; name: string; kind: string; online: boolean }
export interface SharedState {
  version: number;
  active: string | null;
  incoming: { device: string; since: number } | null;
  ask: { device: string; since: number; by: string } | null;
  /** `position` (s) at server time `at` (s since epoch); `now` is the server time when this was sent. */
  position: number;
  at: number;
  now: number;
  playing: boolean;
  track_id: string | null;
  pos: number;
  order: number[];
  queue: string[];
  shuffle: boolean;
  repeat: "off" | "all" | "one";
  label: string;
  duration: number;
  list_version: number;
  /** When the player was last closed (island swiped away); null once something plays again. */
  closed?: number | null;
  /** When Play was last pressed on the active device (server time); an older server does not say. */
  pressed?: number;
  /** When something last played (server time). */
  played_at?: number;
  /** Nothing has played for an hour: a device that opens keeps its own last track. */
  stale?: boolean;
  devices: SharedDevice[];
  /** Devices with their own player (Play Separately) that take music sent to them; an older server names none. */
  apart?: Omit<SharedDevice, "online">[];
}

/** Music sent to a device with its own player. */
export interface SentMusic extends Pick<SharedState, "track_id" | "position" | "pos" | "order" | "queue" | "shuffle" | "repeat" | "label"> {
  id: string;
  list: string[];
}

export const getSharedList = () => apiGet<{ list_version: number; list: string[] }>("/playback/list");

/** A playback state as the server sends it (an error body, like the 503 while the library server is away, is not). */
export function isSharedState(x: unknown): x is SharedState {
  const s = x as Partial<SharedState> | null;
  return !!s && typeof s === "object" && typeof s.version === "number" && Array.isArray(s.devices);
}

const ANSWER_MS = 5000;
const silence = () => new Promise<never>((_, no) => setTimeout(() => no(new Error("no answer")), ANSWER_MS));

/** Send music to a device with its own player; false when it did not start there (the server waits for it, 9 s). */
export const sendMusic = (body: object) => apiPost<{ ok: boolean }>("/playback/send", body).then((r) => r.ok, () => false);
export const musicReceived = (body: { id: string; ok: boolean }) => apiPost("/playback/received", body).catch(() => {});

/** POST that also returns the 409 body (the current state) instead of throwing. No state: the server gave no answer. */
export async function postShared(path: "report" | "take" | "started" | "cancel" | "transfer" | "close", body: object): Promise<{ ok: boolean; state: SharedState | null }> {
  try {
    const r = await Promise.race([silence(), serverFetch(`/playback/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })]);
    const json: unknown = await r.json().catch(() => null);
    return { ok: r.ok, state: isSharedState(json) ? json : null };
  } catch {
    return { ok: false, state: null };
  }
}
