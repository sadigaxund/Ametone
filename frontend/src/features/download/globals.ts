import { useSource } from "@/stores/downloadSource";

let registered = false;

/** Clear this session's preview mixes when the page closes; the source cache and uploads stay. */
export function registerDownloadGlobals() {
  if (registered) return;
  registered = true;
  window.addEventListener("beforeunload", () => {
    const u = useSource.getState().url;
    if (u) navigator.sendBeacon(`/preview-cache/clear?url=${encodeURIComponent(u)}`);
  });
}
