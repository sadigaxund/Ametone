// Your own background image (docs/plan.md phase 11), kept per account on the server.
import { apiDelete, apiGet, apiPut } from "./client";
import { mediaUrl } from "./server";

export interface BackgroundInfo {
  has: boolean;
  who: string;
  v?: string;
  width?: number;
  height?: number;
  /** 0 dark .. 1 light, measured when it arrived. */
  brightness?: number;
}

export const getBackground = () => apiGet<BackgroundInfo>("/background");
export const putBackground = (imageBase64: string) => apiPut<BackgroundInfo>("/background", { image_base64: imageBase64 });
export const deleteBackground = () => apiDelete<{ has: false }>("/background");
export const backgroundUrl = (b: BackgroundInfo, blur: number) =>
  mediaUrl(`/backgrounds/${encodeURIComponent(b.who)}/image?v=${b.v ?? ""}${blur ? `&blur=${blur}` : ""}`);
