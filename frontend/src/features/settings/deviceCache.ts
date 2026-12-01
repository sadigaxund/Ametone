import { removeAllStored } from "@/features/offline/store";
import { useOfflinePrefs } from "@/features/offline/prefs";
import { scheduleSync } from "@/features/offline/sync";

/**
 * Empties this device and keeps it empty: nothing is kept any more and automatic copies turn off, so the engine has
 * nothing to download again (it used to refetch everything at once). Settings, quality and budget stay.
 */
export async function clearDeviceCache(): Promise<void> {
  useOfflinePrefs.getState().set({ kept: [], autoCopies: false, autoCopiesChosen: true });
  await removeAllStored();
  if (typeof caches !== "undefined") await caches.delete("youtify-audio-v1");
  scheduleSync(0);
}
