// The selection bar's actions for the Trash and a Shared list (mock S1: every track list gets it).
import { deleteForever, editShare, restoreTrack, sharesKey, type LibraryItem, type TrashItem } from "@/api";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { clearSelection, useSelection } from "@/stores/selection";
import type { PhoneAudio } from "@/api/local/native";
import { importPhoneFiles } from "@/features/download/phone/phoneImport";
import { startPhoneReview } from "@/features/download/phone/phoneReview";
import { libraryKey, playlistsKey } from "../data";

const n = (k: number) => `${k} track${k === 1 ? "" : "s"}`;

/** A Trash entry as a row: its track id is its id. */
export type TrashRow = TrashItem & { id: string };

const trashPicked = () => useSelection.getState().items as TrashRow[];

async function eachTrash(work: (t: TrashRow) => Promise<unknown>, done: (k: number) => string) {
  let ok = 0;
  for (const t of trashPicked()) {
    try {
      await work(t);
      ok++;
    } catch (e) {
      toastError(`${t.title}: ${e instanceof Error ? e.message : "failed"}`);
    }
  }
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["trash"] }),
    queryClient.invalidateQueries({ queryKey: libraryKey }),
    queryClient.invalidateQueries({ queryKey: playlistsKey }),
  ]);
  if (ok) toastInfo(done(ok));
  clearSelection();
}

export const selRestore = () => eachTrash((t) => restoreTrack(t.track_id), (k) => `Restored ${n(k)}`);

export async function selDeleteForever() {
  const k = trashPicked().length;
  const ok = await confirm({
    title: `Delete ${n(k)} for good?`, description: "The tracks and their files are deleted for good.", confirmLabel: "Delete for Good", destructive: true,
  });
  if (ok) await eachTrash((t) => deleteForever(t.track_id), (d) => `Deleted ${n(d)} for good`);
}

export async function selRemoveFromShare(token: string) {
  const list = useSelection.getState().items as LibraryItem[];
  try {
    await editShare(token, { remove: list.map((t) => t.track_id || t.youtube_id) });
    await queryClient.invalidateQueries({ queryKey: sharesKey });
    toastInfo(`Removed ${n(list.length)} from the Shared list`);
  } catch (e) {
    toastError(e instanceof Error ? e.message : String(e));
  }
  clearSelection();
}

/** A file found by This Phone search as a row: its uri is its id. */
export type PhoneRow = PhoneAudio & { id: string };

const phonePicked = () => useSelection.getState().items as PhoneRow[];

/** Straight into the library with the tags they have (no title or artist: Unresolved). */
export async function selPhoneAsTheyAre() {
  const { ctx } = useSelection.getState();
  const files = phonePicked();
  clearSelection();
  await importPhoneFiles(files);
  ctx?.after?.();
}

/** One after another in Import's editor ("Reviewing 2 of 5"). */
export function selPhoneReview() {
  const files = phonePicked();
  clearSelection();
  void startPhoneReview(files);
}
