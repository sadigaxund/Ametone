import { removeAllStored } from "@/features/offline/store";
import { useOfflinePrefs } from "@/features/offline/prefs";
import { scheduleSync } from "@/features/offline/sync";

/** Empties this device and turns automatic copies off, so nothing is downloaded again. Quality and budget stay. */
export async function clearDeviceCache(): Promise<void> {
  useOfflinePrefs.getState().set({ kept: [], autoCopies: false, autoCopiesChosen: true });
  await removeAllStored();
  scheduleSync(0);
}
