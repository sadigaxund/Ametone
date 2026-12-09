// Stored copies in the Android app (docs/plan.md 15.8): the app has no service worker, so the player asks here for a
// complete copy of the track in this device's offline folder and plays it from a blob address instead of the server.
// Names as in names.ts; the asked quality first, then the other one (as public/sw.js does).
import { audioVersion, type LibraryItem } from "@/api";
import { trackKey } from "@/features/library/filter";
import { fileBase, type Quality } from "./names";
import { offlineDir, useOffline } from "./store";
import { aheadReady } from "./ahead";

let current = "";

/** A blob address for the stored copy of `track`, or null when this device has none complete. */
export async function storedCopy(track: LibraryItem, compact: boolean): Promise<string | null> {
  if (track.id <= 0 || track.share || !useOffline.getState().supported || (useOffline.getState().byTrack[track.id]?.state !== "stored" && !aheadReady.has(track.id))) return null;
  const order: Quality[] = compact ? ["compact", "original"] : ["original", "compact"];
  try {
    const dir = await offlineDir();
    for (const q of order) {
      const base = fileBase(trackKey(track), audioVersion(track), q);
      try {
        const ok = JSON.parse(await (await (await dir.getFileHandle(`${base}.ok`)).getFile()).text()) as { type?: string };
        const file = await (await dir.getFileHandle(base)).getFile();
        if (current) URL.revokeObjectURL(current);
        current = URL.createObjectURL(ok.type ? new Blob([file], { type: ok.type }) : file);
        return current;
      } catch {
        /* not this quality */
      }
    }
  } catch {
    /* no folder */
  }
  return null;
}
