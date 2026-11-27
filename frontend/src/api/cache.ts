import { apiGet, apiPost } from "./client";

export interface HotCacheStatus {
  budget: number;
  used: number;
  tracks: number;
}

export interface CachePlan {
  tracks: { id: number; url: string; size: number }[];
}

export const getHotCacheStatus = () => apiGet<HotCacheStatus>("/cache/status");
export const refreshHotCache = () => apiPost<unknown>("/cache/refresh");
export const getCachePlan = () => apiGet<CachePlan>("/cache-plan");
