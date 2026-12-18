// Stored copies in the Android app, which has no service worker: the player asks here and plays a complete copy from a
// blob address. The asked quality first, then the other.
import { audioVersion, type LibraryItem } from "@/api";
import { trackKey } from "@/features/library/filter";
import { fileBase, type Quality } from "./names";
import { offlineDir, useOffline } from "./store";

let current = "";

/** The files themselves are asked, not `byTrack`: that fills only after a sync, which a silent server holds up for minutes.
 *  A blob address for the stored copy of `track`, or null when this device has none complete. */
export async function storedCopy(track: LibraryItem, compact: boolean): Promise<string | null> {
  if (track.id <= 0 || track.share || track.file || !useOffline.getState().supported) return null;
  const order: Quality[] = compact ? ["compact", "original"] : ["original", "compact"];
  try {
    const dir = await offlineDir();
    for (const q of order) {
      const base = fileBase(trackKey(track), audioVersion(track), q);
      try {
        const ok = JSON.parse(await (await (await dir.getFileHandle(`${base}.ok`)).getFile()).text()) as { type?: string; size?: number };
        const file = await (await dir.getFileHandle(base)).getFile();
        if (ok.size !== undefined && ok.size !== file.size) continue;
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
