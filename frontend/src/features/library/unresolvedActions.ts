// Unresolved: Resolve takes tracks into the library as they are, Review opens them in the editor, and a library track can
// be moved back there.
import { ApiError, patchTrack, resolveTracks, setTracksAside, type LibraryItem } from "@/api";
import { hasFeature } from "@/api/compat";
import { isPhoneLibrary } from "@/api/server";
import { useConfig } from "@/app/configStore";
import { queryClient } from "@/app/queryClient";
import { navigate } from "@/app/router";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { startReview } from "@/stores/reviewQueue";
import { clearSelection } from "@/stores/selection";
import { libraryKey } from "./data";
import { paths } from "./route";
import { changeRows, mergeRow } from "./rows";
import { inListOrder } from "./select/selectActions";

const n = (k: number) => `${k} track${k === 1 ? "" : "s"}`;
const base = (t: LibraryItem) => (t.filename || "").split("/").pop()!.replace(/\.[^.]+$/, "").trim();

/** These tracks leave Unresolved as they are, at once (VIS-25); those the server refuses come back. A server without
 *  POST /library/resolve gets the file name as a missing title. Resolves with how many it took. */
export async function resolveHere(list: LibraryItem[]): Promise<number> {
  const undo = changeRows(list.map((t) => t.id), (t) => ({ ...t, unresolved: false }));
  void queryClient.invalidateQueries({ queryKey: ["phone-folders"] }); // the phone's tracks beside a server: their own small list
  try {
    const r = await resolveTracks(list.map((t) => t.id));
    if (r.ids) {
      const took = new Set(r.ids);
      for (const t of list) if (!took.has(t.id)) undo(t.id);
      return r.ids.length;
    }
    // full-refetch: an older server says only how many it took, not which.
    if (r.resolved < list.length) await queryClient.invalidateQueries({ queryKey: libraryKey });
    return r.resolved;
  } catch (e) {
    if (!(e instanceof ApiError) || (e.status !== 404 && e.status !== 405)) {
      for (const t of list) undo(t.id);
      throw e;
    }
  }
  let done = 0;
  for (const t of list) {
    try {
      mergeRow(await patchTrack(t.id, { title: t.title?.trim() || base(t) || "Untitled" }));
      done++;
    } catch (err) {
      undo(t.id);
      console.warn("Resolve failed", err);
    }
  }
  return done;
}

/** Resolve these tracks and say how it went. */
export async function resolve(list: LibraryItem[]) {
  try {
    const done = await resolveHere(list);
    if (done) toastInfo(`Resolved ${n(done)}`);
    if (done < list.length) toastError(`${n(list.length - done)} not resolved`);
  } catch (e) {
    toastFail("Could not resolve those tracks", "Resolve failed", e);
  }
}

/** The editor opens these tracks one after another ("Reviewing 2 of 5"); a single one just opens. */
export function review(list: LibraryItem[]) {
  if (!list.length) return;
  if (list.length > 1) startReview(list.map((t) => t.id), window.location.hash.replace(/^#\/?/, "") || "library");
  navigate(paths.edit(list[0]!.id));
}

/** Out of the library's lists and into Unresolved, at once. Places in playlists, Favorites and plays stay. */
export async function moveToUnresolved(list: LibraryItem[]) {
  const undo = changeRows(list.map((t) => t.id), (t) => ({ ...t, unresolved: true }));
  let took = new Set<number>();
  try {
    took = new Set((await setTracksAside(list.map((t) => t.id))).ids);
    if (took.size) toastInfo(`Moved ${n(took.size)} to Unresolved`);
    if (took.size < list.length) toastError(`${n(list.length - took.size)} not moved to Unresolved`);
  } catch (e) {
    toastFail("Could not move to Unresolved", "Move to Unresolved failed", e);
  }
  for (const t of list) if (!took.has(t.id)) undo(t.id);
}

/** The server, and for a desktop app the one it passes calls to, has Move to Unresolved; the phone's own library too. */
export const useCanSetAside = () => useConfig(({ config: c }) =>
  isPhoneLibrary() || (hasFeature(c, "set-aside") && (c?.library?.mode !== "remote" || !!c.owner_features?.includes("set-aside"))));

/** The selection's: it ends at once. */
const picked = () => {
  const list = inListOrder();
  clearSelection();
  return list;
};
export const selResolve = () => resolve(picked());
export const selReview = () => review(picked());
export const selSetAside = () => moveToUnresolved(picked());
