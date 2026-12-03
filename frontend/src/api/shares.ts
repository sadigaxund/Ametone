import { useConfig } from "@/app/configStore";
import { serverLink } from "./server";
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
/** The address a guest opens: the server's Public Address when set, else the server this page talks to. */
export function shareBase(): string {
  return useConfig.getState().config?.public_url || serverLink().base || window.location.origin;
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
