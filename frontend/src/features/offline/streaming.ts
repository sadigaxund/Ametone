import { useConfig } from "@/app/configStore";
import { useOfflinePrefs } from "./prefs";

/**
 * Streaming Quality for a track that is not on this device: Compact always, never, or only on mobile data
 * (which only Android reports; elsewhere "on data" means Original). Needs Compact copies on the server.
 * A stored copy is used whatever this says (the service worker prefers the asked quality, then any).
 */
export function streamCompact(): boolean {
  if (!useConfig.getState().config?.compact) return false;
  const pref = useOfflinePrefs.getState().streamingQuality;
  if (pref === "compact") return true;
  if (pref === "original") return false;
  return (navigator as unknown as { connection?: { type?: string } }).connection?.type === "cellular";
}
