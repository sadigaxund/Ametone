import { serverFetch } from "./server";
import { apiGet } from "./client";

/** Shared playback across devices (docs/shared-playback-design.md); the server's view, as every device sees it. */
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
  /** When the player was last closed (island swiped away; owner 2026-12-08); null once something plays again. */
  closed?: number | null;
  devices: SharedDevice[];
}

export const getSharedList = () => apiGet<{ list_version: number; list: string[] }>("/playback/list");

/** A playback state as the server sends it (an error body, like the 503 while the library server is away, is not). */
export function isSharedState(x: unknown): x is SharedState {
  const s = x as Partial<SharedState> | null;
  return !!s && typeof s === "object" && typeof s.version === "number" && Array.isArray(s.devices);
}

/** POST that also returns the 409 body (the current state) instead of throwing. Any other body is not a state. */
export async function postShared(path: "report" | "take" | "started" | "cancel" | "transfer" | "close", body: object): Promise<{ ok: boolean; state: SharedState | null }> {
  try {
    const r = await serverFetch(`/playback/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json: unknown = await r.json().catch(() => null);
    return { ok: r.ok, state: isSharedState(json) ? json : null };
  } catch {
    return { ok: false, state: null };
  }
}
