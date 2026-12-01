import { apiGet, apiPost } from "./client";

export interface HotCacheStatus {
  budget: number;
  used: number;
  tracks: number;
  /** Compact (Opus) copies on the cache SSD: bytes, copies made, playable tracks. */
  compact?: { used: number; tracks: number; total: number; available: boolean };
  /** Rendered effect previews against their size limit. */
  preview?: { used: number; budget: number };
}

export interface CachePlan {
  tracks: { id: number; url: string; size: number }[];
}

export const getHotCacheStatus = () => apiGet<HotCacheStatus>("/cache/status");
export const refreshHotCache = () => apiPost<unknown>("/cache/refresh");
/** Favorites, then most played, then recent, greedy-filled into `budgetGb` (the server's hot tier budget when omitted). */
export const getCachePlan = (budgetGb?: number) =>
  apiGet<CachePlan>("/cache-plan", budgetGb == null ? {} : { query: { budget_gb: budgetGb } });
/** Bytes per track id, for planning what fits on a device. */
export const getLibrarySizes = () =>
  apiGet<{ sizes: Record<string, number>; compact?: Record<string, number> }>("/library/sizes");
