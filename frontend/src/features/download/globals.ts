import { useSource } from "@/stores/downloadSource";

let registered = false;

/**
 * Clear this session's preview "mix" renders when the page closes (the source cache is
 * kept; the server's 2 h sweep is the backstop). Uploads are not cleared.
 */
export function registerDownloadGlobals() {
  if (registered) return;
  registered = true;
  window.addEventListener("beforeunload", () => {
    const u = useSource.getState().urlText.trim();
    if (u) navigator.sendBeacon(`/preview-cache/clear?url=${encodeURIComponent(u)}`);
  });
}
