// A guest's hearts (guest mode, app/guest.ts): they count on the share link, never on the owner's Favorites. This
// browser remembers which tracks it hearted; the server counts each browser once (its visit cookie) and its answer,
// totals and this browser's own hearts, wins over what was remembered here.
import { create } from "zustand";
export { shortCount } from "@/util/count";
import type { LibraryItem } from "@/api";
import { serverFetch } from "@/api/server";
import { GUEST, guestPath } from "@/app/guest";
import { updateTrack } from "@/features/player/playback";

const KEY = `ametone.guest-hearts.${GUEST ?? ""}`;

interface Hearts {
  mine: Record<string, boolean>;
  counts: Record<string, number>;
  /** The heart on the whole list (null: hearts are off, or an older server). */
  list: { count: number; mine: boolean } | null;
}

function read(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

export const useGuestHearts = create<Hearts>(() => ({ mine: read(), counts: {}, list: null }));

export const heartKey = (t: Pick<LibraryItem, "track_id" | "youtube_id">) => t.track_id || t.youtube_id;

/** The server's totals, and this browser's hearts as the server knows them (older servers send no `mine`). */
export function serverHearts(d: { hearts: Record<string, number>; mine?: Record<string, boolean>; list?: Hearts["list"] }) {
  if (d.list !== undefined) useGuestHearts.setState({ list: d.list });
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


/** Heart (or un-heart) the whole list; the server counts each browser once. */
export async function guestHeartList() {
  const cur = useGuestHearts.getState().list;
  if (!cur) return;
  const on = !cur.mine;
  useGuestHearts.setState({ list: { count: Math.max(0, cur.count + (on ? 1 : -1)), mine: on } });
  try {
    const r = await serverFetch(guestPath("/api/heart"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ list: true, on }) });
    if (r.ok) serverHearts((await r.json()) as Parameters<typeof serverHearts>[0]);
  } catch {
    /* offline: it stays as pressed */
  }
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
