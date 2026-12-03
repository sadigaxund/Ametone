import { apiDelete, apiGet, apiPatch, apiPost } from "./client";

export type ShareKind = "playlist" | "favorites" | "track";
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
}

export const sharesKey = ["shares"] as const;
export const listShares = () => apiGet<{ shares: ShareLink[] }>("/shares");
export const createShare = (body: { kind: ShareKind; ref: string; title: string; duration: ShareDuration; slug?: string; allow_save: boolean; show_hearts: boolean }) =>
  apiPost<ShareLink>("/shares", body);
export const editShare = (token: string, patch: { extend?: Exclude<ShareDuration, "once">; end?: boolean; allow_save?: boolean; show_hearts?: boolean }) =>
  apiPatch<ShareLink>(`/shares/${encodeURIComponent(token)}`, patch);
export const deleteShare = (token: string) => apiDelete<{ ok: boolean }>(`/shares/${encodeURIComponent(token)}`);
/** The address a guest opens. Uses this page's address: open Ametone at its public address to share it outside. */
export const shareUrl = (token: string) => `${window.location.origin}/share/${encodeURIComponent(token)}/`;
