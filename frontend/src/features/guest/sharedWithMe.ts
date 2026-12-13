// Shared with Me (docs/plan.md 26, W1): links other people shared, saved on this device. A bookmark, nothing copied:
// the tracks stay on the link's server and play from there while the link lives. Kept in localStorage, per device.
import { create } from "zustand";
import { isOwnLink } from "./ownLink";
import { guestFetch, linkKey, type GuestLink } from "./link";

export interface SavedLink extends GuestLink {
  title: string;
  /** The list's picture on its server (an address), or null. */
  cover: string | null;
  /** When the link stops (unix seconds), null while it has no end. */
  endsAt: number | null;
  /** The server said it has ended (or it is gone). */
  ended: boolean;
  savedAt: number;
}

const KEY = "ametone.shared-with-me";

function read(): SavedLink[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x): x is SavedLink => !!x && typeof x.base === "string" && typeof x.token === "string") : [];
  } catch {
    return [];
  }
}

export const useSharedWithMe = create<{ links: SavedLink[] }>(() => ({ links: read() }));

function write(links: SavedLink[]) {
  useSharedWithMe.setState({ links });
  try {
    localStorage.setItem(KEY, JSON.stringify(links));
  } catch {
    /* storage full: kept for this session */
  }
}

export const findSaved = (l: GuestLink) => useSharedWithMe.getState().links.find((x) => linkKey(x) === linkKey(l)) ?? null;
export const useSaved = (l: GuestLink | null) => useSharedWithMe((s) => (l ? s.links.find((x) => linkKey(x) === linkKey(l)) ?? null : null));

/** Save a link (newest first), or update what is known about one already saved. */
export function saveLink(l: GuestLink, info: Pick<SavedLink, "title" | "cover" | "endsAt" | "ended">) {
  const links = useSharedWithMe.getState().links;
  const old = links.find((x) => linkKey(x) === linkKey(l));
  const next: SavedLink = { base: l.base, token: l.token, ...info, savedAt: old?.savedAt ?? Date.now() };
  write(old ? links.map((x) => (x === old ? next : x)) : [next, ...links]);
}

/** Update a saved link only (an unsaved one stays unsaved). */
export function noteLink(l: GuestLink, info: Partial<Pick<SavedLink, "title" | "cover" | "endsAt" | "ended">>) {
  const links = useSharedWithMe.getState().links;
  if (!links.some((x) => linkKey(x) === linkKey(l))) return;
  write(links.map((x) => (linkKey(x) === linkKey(l) ? { ...x, ...info } : x)));
}

export function removeLink(l: GuestLink) {
  write(useSharedWithMe.getState().links.filter((x) => linkKey(x) !== linkKey(l)));
}

/** A saved link has ended once the server says so, or once its end has passed. */
export const isEnded = (x: SavedLink, now = Date.now()) => x.ended || (x.endsAt !== null && x.endsAt * 1000 <= now);

let checked = false;

/** Ask each saved link's server once per start whether it still lives (the owner may end or extend it). Offline:
 *  nothing changes. */
export function checkSavedLinks() {
  if (checked) return;
  checked = true;
  for (const x of useSharedWithMe.getState().links) void check(x);
}

async function check(x: SavedLink) {
  if (await isOwnLink(x)) return removeLink(x); // your own list, saved before links knew that (SHR-26)
  if (x.ended) return;
  guestFetch(x, "/api/info")
    .then(async (r) => {
      if (r.status === 404) return noteLink(x, { ended: true });
      if (!r.ok) return;
      const d = (await r.json()) as { title?: string; ends_at?: number | null };
      noteLink(x, { title: d.title || x.title, endsAt: d.ends_at ?? null });
    })
    .catch(() => {});
}
