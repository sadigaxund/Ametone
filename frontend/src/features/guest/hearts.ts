// A guest's hearts (guest mode, app/guest.ts): they count on the share link, never on the owner's Favorites. This
// browser remembers which tracks it hearted; the server counts each browser once (its visit cookie) and its answer,
// totals and this browser's own hearts, wins over what was remembered here.
import { create } from "zustand";
import type { LibraryItem } from "@/api";
import { serverFetch } from "@/api/server";
import { GUEST, guestPath } from "@/app/guest";
import { updateTrack } from "@/features/player/playback";

const KEY = `ametone.guest-hearts.${GUEST ?? ""}`;

interface Hearts {
  mine: Record<string, boolean>;
  counts: Record<string, number>;
}

function read(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

export const useGuestHearts = create<Hearts>(() => ({ mine: read(), counts: {} }));

export const heartKey = (t: Pick<LibraryItem, "track_id" | "youtube_id">) => t.track_id || t.youtube_id;

/** The server's totals, and this browser's hearts as the server knows them (older servers send no `mine`). */
export function serverHearts(d: { hearts: Record<string, number>; mine?: Record<string, boolean> }) {
  if (!d.mine) {
    useGuestHearts.setState({ counts: d.hearts });
    return;
  }
  useGuestHearts.setState({ counts: d.hearts, mine: d.mine });
  try {
    localStorage.setItem(KEY, JSON.stringify(d.mine));
  } catch {
    /* this visit only */
  }
}

/** 4 · 54 · 243 · 1.4K · 35K · 5.7M: at most four characters. */
export function shortCount(n: number): string {
  if (n < 1000) return String(n);
  const [d, u] = n < 1e6 ? [1e3, "K"] : [1e6, "M"];
  const v = n / d;
  return (v < 10 ? (Math.floor(v * 10) / 10).toString() : String(Math.min(999, Math.floor(v)))) + u;
}

export async function guestHeart(track: LibraryItem) {
  const id = heartKey(track);
  const on = !useGuestHearts.getState().mine[id];
  const mine = { ...useGuestHearts.getState().mine, [id]: on };
  useGuestHearts.setState({ mine });
  updateTrack(track.id, (t) => ({ ...t, favorite: on }));
  try {
    localStorage.setItem(KEY, JSON.stringify(mine));
  } catch {
    /* this visit only */
  }
  try {
    const r = await serverFetch(guestPath("/api/heart"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ track_id: id, on }) });
    if (r.ok) serverHearts((await r.json()) as { hearts: Record<string, number>; mine?: Record<string, boolean> });
  } catch {
    /* offline: the heart stays here */
  }
}
