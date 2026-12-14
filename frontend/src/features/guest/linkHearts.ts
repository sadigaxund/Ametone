// Hearts on someone else's link opened in the app (docs/plan.md 26): they count on that link, as this device's
// guest (SHR-24), never in your own Favorites. The server's answer wins over what was pressed here.
import { create } from "zustand";
import type { LibraryItem } from "@/api";
import { updateTrack } from "@/features/player/playback";
import { guestFetch, linkKey, shareOf, type GuestLink } from "./link";

export interface LinkHearts {
  mine: Record<string, boolean>;
  counts: Record<string, number>;
  /** The heart on the whole list; null while hearts are off or the server is older. */
  list: { count: number; mine: boolean } | null;
}

const EMPTY: LinkHearts = { mine: {}, counts: {}, list: null };

export const useLinkHearts = create<Record<string, LinkHearts>>(() => ({}));

export const heartKey = (t: Pick<LibraryItem, "track_id" | "youtube_id">) => t.track_id || t.youtube_id;
export const heartsOf = (s: Record<string, LinkHearts>, l: GuestLink) => s[linkKey(l)] ?? EMPTY;

type Answer = { hearts: Record<string, number>; mine?: Record<string, boolean>; list?: LinkHearts["list"] };

/** The server's totals and this device's own hearts. */
export function takeHearts(l: GuestLink, d: Answer) {
  const k = linkKey(l);
  const cur = useLinkHearts.getState()[k] ?? EMPTY;
  useLinkHearts.setState({ [k]: { counts: d.hearts ?? {}, mine: d.mine ?? cur.mine, list: d.list === undefined ? cur.list : d.list } });
}

async function send(l: GuestLink, body: object) {
  try {
    const r = await guestFetch(l, "/api/heart", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (r.ok) takeHearts(l, (await r.json()) as Answer);
  } catch {
    /* offline: it stays as pressed until the page is opened again */
  }
}

export function heartLinkList(l: GuestLink) {
  const k = linkKey(l);
  const cur = useLinkHearts.getState()[k] ?? EMPTY;
  if (!cur.list) return;
  const on = !cur.list.mine;
  useLinkHearts.setState({ [k]: { ...cur, list: { count: Math.max(0, cur.list.count + (on ? 1 : -1)), mine: on } } });
  void send(l, { list: true, on });
}

/** Heart a link's track (the player's heart and the rows'). */
export function heartLinkTrack(track: LibraryItem) {
  if (!track.share) return;
  const l = shareOf(track.share);
  const k = linkKey(l);
  const cur = useLinkHearts.getState()[k] ?? EMPTY;
  const id = heartKey(track);
  const on = !cur.mine[id];
  useLinkHearts.setState({ [k]: { ...cur, mine: { ...cur.mine, [id]: on } } });
  updateTrack(track.id, (t) => ({ ...t, favorite: on }));
  void send(l, { track_id: id, on });
}
