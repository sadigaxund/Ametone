import { listLibrary, type LibraryItem } from "@/api";
import { loadedDoc } from "@/api/local/db";
import { uploadTracks, uploadedAs } from "@/api/local/links";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { libraryKey } from "./data";
import { carryLists } from "./carryLists";

/** Is this phone track (a row beside the server's library, negative id) already on the server? */
export function onServer(trackId: string): boolean {
  const d = loadedDoc();
  return !!d && !!uploadedAs(d, trackId);
}

/** Upload phone tracks (their positive ids) to the server, then say how it went and reload the lists. */
export async function uploadPhone(ids: number[]) {
  const r = await uploadTracks(ids);
  // Their phone playlists and Favorites come along (carryLists.ts); a failure there leaves the upload itself done.
  const carried = await carryLists(r.pairs.map((x) => x.phone)).catch((e: unknown) => {
    toastError(`Uploaded, but the playlists and Favorites did not follow: ${e instanceof Error ? e.message : String(e)}`);
    return { favorites: 0, playlists: 0 };
  });
  await queryClient.invalidateQueries();
  const lists = [carried.playlists ? `${carried.playlists} playlist${carried.playlists === 1 ? "" : "s"}` : "", carried.favorites ? `${carried.favorites} Favorite${carried.favorites === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
  if (r.sent) toastInfo(`Uploaded ${r.sent} track${r.sent === 1 ? "" : "s"}`, `They are on the server now and play from this phone's files.${lists ? ` Added to ${lists} there too.` : ""}`);
  if (r.errors.length) toastError(`Not uploaded: ${r.errors.slice(0, 3).join("; ")}${r.errors.length > 3 ? ` and ${r.errors.length - 3} more` : ""}`);
  if (!r.sent && !r.errors.length) toastInfo("Already on the server");
}

/**
 * The server's copy of a phone track (docs/plan.md 15.4b): uploaded first when it is not there yet, so Add to… and
 * Share can use it. null when the upload failed (already said in a toast).
 */
export async function serverCopy(phoneTrackId: string, phoneId: number): Promise<LibraryItem | null> {
  if (!onServer(phoneTrackId)) await uploadPhone([phoneId]);
  const d = loadedDoc();
  const tid = d && uploadedAs(d, phoneTrackId);
  if (!tid) return null;
  const items = await queryClient.fetchQuery({ queryKey: libraryKey, queryFn: listLibrary, staleTime: 0 });
  return items.items.find((i) => i.track_id === tid && i.id > 0) ?? null;
}
