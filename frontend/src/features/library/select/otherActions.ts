// The selection bar's actions for the Trash and a Shared list (mock S1: every track list gets it).
import { editShare, sharesKey, type LibraryItem, type TrashItem } from "@/api";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { clearSelection, useSelection } from "@/stores/selection";
import { forgetNow, restoreNow } from "../trashNow";

const n = (k: number) => `${k} track${k === 1 ? "" : "s"}`;

/** A Trash entry as a row: its track id is its id. */
export type TrashRow = TrashItem & { id: string };

const trashPicked = () => useSelection.getState().items as TrashRow[];

/** At once (VIS-25): the picked rows leave the Trash now and the selection ends; refused ones come back. */
export async function selRestore() {
  const list = trashPicked();
  clearSelection();
  const refused = await restoreNow(list);
  if (list.length > refused.length) toastInfo(`Restored ${n(list.length - refused.length)}`);
  if (refused.length) toastError(`${n(refused.length)} not restored`);
}

export async function selDeleteForever() {
  const list = trashPicked();
  const ok = await confirm({
    title: `Delete ${n(list.length)} for good?`, description: "The tracks and their files are deleted for good.", confirmLabel: "Delete for Good", destructive: true,
  });
  if (!ok) return;
  clearSelection();
  const refused = await forgetNow(list);
  if (list.length > refused.length) toastInfo(`Deleted ${n(list.length - refused.length)} for good`);
  if (refused.length) toastError(`${n(refused.length)} not deleted`);
}

export async function selRemoveFromShare(token: string) {
  const list = useSelection.getState().items as LibraryItem[];
  try {
    await editShare(token, { remove: list.map((t) => t.track_id || t.youtube_id) });
    await queryClient.invalidateQueries({ queryKey: sharesKey });
    toastInfo(`Removed ${n(list.length)} from the Shared list`);
  } catch (e) {
    toastFail("Could not remove those tracks", "Remove from share failed", e);
  }
  clearSelection();
}
