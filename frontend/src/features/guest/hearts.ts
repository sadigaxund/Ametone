// A guest's hearts (guest mode, app/guest.ts): they count on the share link, never on the owner's Favorites. This
// browser remembers which tracks it hearted; the link's totals come back from the server.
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
    if (r.ok) useGuestHearts.setState({ counts: ((await r.json()) as { hearts: Record<string, number> }).hearts });
  } catch {
    /* offline: the heart stays here */
  }
}
