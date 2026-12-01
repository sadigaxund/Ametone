import { removeAllStored } from "@/features/offline/store";
import { scheduleSync } from "@/features/offline/sync";

/** Removes every stored track; the offline engine then downloads what this device keeps again. */
export async function clearDeviceCache(): Promise<void> {
  await removeAllStored();
  if (typeof caches !== "undefined") await caches.delete("youtify-audio-v1");
  scheduleSync(0);
}
