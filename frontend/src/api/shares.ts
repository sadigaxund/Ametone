import { useConfig } from "@/app/configStore";
import { mediaUrl, serverLink } from "./server";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "./client";

/** "group": a Browse group (artist, album, genre, a tag value); ref "field\u0000value". */
/** "tracks": picked one by one. */
export type ShareKind = "playlist" | "favorites" | "track" | "group" | "tracks";
export type ShareDuration = "once" | "15m" | "1h" | "24h" | "7d" | "forever";

export interface ShareLink {
  token: string;
  kind: ShareKind;
  ref: string;
  title: string;
  created: number;
  expires: number | null;
  duration: ShareDuration;
  ended: number | null;
  allow_save: boolean;
  show_hearts: boolean;
  state: "live" | "ended";
  opens: number;
  listeners: number;
  seconds: number;
  plays: Record<string, number>;
  hearts: Record<string, number>;
  /** Hearts on the whole list (once per browser). */
  list_hearts?: number;
  /** The Shared list's own tracks (track ids), in order. */
  track_ids: string[];
  /** Version of its custom image; empty while it shows the default. */
  image_v: string;
  /** Version of the copy of its source's picture; empty when the source had none, missing from an older server. */
  copy_v?: string;
  /** Keep Up to Date (SHR-28): tracks, order, name and picture are the source's. */
  follow?: boolean;
  /** There is a list to keep up with (a playlist that still exists, Favorites, a Browse group). */
  can_follow?: boolean;
  /** What guests see and hear behind the list (docs/plan.md 15.6). */
  bg: ShareBg;
}

export type ShareLook = "fog" | "fireflies" | "aurora" | "motes" | "waves" | "bars" | "image" | "none";
/** The rest of a link's Display (names as in features/backdrop/prefs.ts and app/rain.ts); unset = the default. */
export interface ShareDisplay {
  /** The look's own settings (features/backdrop/prefs.ts), so guests see it as the owner set it (2026-12-06). */
  waves?: "eased" | "ridgeline" | "swell";
  ridgeTrue?: boolean;
  ridgeMirror?: boolean;
  barsMirrored?: boolean;
  barsHeight?: number;
  auroraPosition?: number;
  auroraSpread?: number;
  amount?: Partial<Record<"fog" | "fireflies" | "aurora" | "motes" | "waves" | "bars", number>>;
  reaction?: Partial<Record<"fog" | "fireflies" | "aurora" | "motes" | "waves" | "bars", number>>;
  rain?: "off" | "drizzle" | "steady";
  ripples?: boolean;
  /** "image" only on links made before 2026-12-14: shown as Native ("rain"). */
  accent?: "rain" | "image" | "cover" | "rgb" | "custom";
  accentHue?: number;
  fit?: "fill" | "fit";
  focusX?: number;
  focusY?: number;
  zoom?: number;
  blur?: number;
  dim?: number;
  readability?: "off" | "band" | "auto" | "both";
  bandStart?: number;
  bandEase?: number;
  bandRound?: number;
  bandDark?: number;
}

export interface ShareBg extends ShareDisplay {
  look: ShareLook;
  /** The link's own picture (look "image"), with what the page needs to place and dim it. */
  image: { v: string; width: number; height: number; brightness: number } | null;
}

/** The link's picture, for its owner's preview in Edit. */
export const shareBackgroundUrl = (token: string, v: string) => mediaUrl(`/shares/${encodeURIComponent(token)}/background?v=${encodeURIComponent(v)}`);

export const sharesKey = ["shares"] as const;
export const listShares = () => apiGet<{ shares: ShareLink[] }>("/shares");
export const createShare = (body: { kind: ShareKind; ref: string; title: string; duration: ShareDuration; slug?: string; allow_save: boolean; show_hearts: boolean; track_ids?: string[]; follow?: boolean }) =>
  apiPost<ShareLink>("/shares", body);
export interface SharePatch {
  follow?: boolean;
  extend?: Exclude<ShareDuration, "once">;
  end?: boolean;
  allow_save?: boolean;
  show_hearts?: boolean;
  title?: string;
  add?: string[];
  remove?: string[];
  track_ids?: string[];
  bg?: { look?: ShareLook; settings?: ShareDisplay };
  /** A new address ending: the old address stops working (the answer has the new token). */
  slug?: string;
}
export const editShare = (token: string, patch: SharePatch) => apiPatch<ShareLink>(`/shares/${encodeURIComponent(token)}`, patch);
/** A custom image for a Shared list; null goes back to the copy of its source's. */
export const putShareImage = (token: string, coverBase64: string | null) =>
  apiPut<{ ok: boolean }>(`/shares/${encodeURIComponent(token)}/image`, { cover_base64: coverBase64 });
/** The link's own background picture; null removes it. */
export const putShareBackground = (token: string, imageBase64: string | null) =>
  apiPut<ShareBg>(`/shares/${encodeURIComponent(token)}/background`, { image_base64: imageBase64 });
/** The Shared list's image: its own, else the copy of its source's (SHR-16); null when it has neither. */
export const shareImageUrl = (s: Pick<ShareLink, "token" | "image_v" | "copy_v" | "kind" | "ref">, size?: number) =>
  !s.image_v && (s.kind === "favorites" || s.copy_v === "") ? null : mediaUrl(`/shares/${encodeURIComponent(s.token)}/image?v=${encodeURIComponent(s.image_v || s.copy_v || s.ref)}${size ? `&s=${size}` : ""}`);
export const deleteShare = (token: string) => apiDelete<{ ok: boolean }>(`/shares/${encodeURIComponent(token)}`);
/** The address a guest opens: the server's Public Address when set, else the server this page talks to. */
export function shareBase(): string {
  const c = useConfig.getState().config;
  return c?.public_url || c?.share_base || serverLink().base || window.location.origin;
}
export const shareUrl = (token: string) => `${shareBase()}/share/${encodeURIComponent(token)}/`;
/** The link would only work inside this network (no Public Address, and this page is on a private address). */
export function shareIsLocal(): boolean {
  if (useConfig.getState().config?.public_url) return false;
  try {
    const h = new URL(shareBase()).hostname;
    return h === "localhost" || h.endsWith(".local") || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(h) || !h.includes(".");
  } catch {
    return false;
  }
}

/** Stats › Shared: this account's links together (deleted links' numbers stay in the totals and top tracks). */
export interface ShareSummary {
  live: number;
  total: number;
  opens: number;
  listeners: number;
  seconds: number;
  plays: number;
  list_hearts: number;
  track_hearts: number;
  top_lists: ShareLink[];
  top_tracks: { key: string; plays: number; hearts: number }[];
  /** Guests' listening per day, "YYYY-MM-DD" -> seconds (counted since 2026-12-05). */
  daily: Record<string, number>;
}
export const getShareSummary = () => apiGet<ShareSummary>("/shares/summary");
