// Save in the editor: the details, and the file rebuilt in place only when effects or the cut changed.
import { patchTrack, reprocessTrack, type LibraryItem } from "@/api";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { toPatch } from "@/features/library/edit/draft";
import { mergeRow } from "@/features/library/rows";
import { updateTrack } from "@/features/player";
import { useMeta } from "@/stores/downloadMeta";
import { useEditTrack } from "@/stores/editTrack";
import { usePreview } from "@/stores/previewStore";
import { keepWhole } from "@/features/picture/whole";
import { currentFx } from "../preview/mixFx";
import { cutOf } from "./editMode";

/** Save Changes: the details, then a rebuild in place when the effects or the cut changed. */
export async function saveEdit(): Promise<boolean> {
  const ed = useEditTrack.getState().editing;
  if (!ed) return false;
  useEditTrack.setState({ saving: true });
  try {
    const meta = useMeta.getState();
    let d = await patchTrack(ed.detail.id, toPatch({ ...meta, coverSrc: meta.thumbSrc, coverBase64: meta.thumbBase64 }, meta.delimiter));
    await keepWhole({ kind: "track", id: d.id }, meta.thumbBase64);
    const fx = currentFx(), [start, end] = cutOf(), dur = usePreview.getState().duration;
    const rebuild = ed.hasOriginal && (JSON.stringify(fx) !== ed.baseFx || start !== ed.baseCut[0] || end !== ed.baseCut[1]);
    if (rebuild) {
      d = await reprocessTrack(ed.detail.id, { fx, start_time: start > 0.05 ? start : null, end_time: end < dur - 0.05 ? end : null });
    }
    // A new picture has a new address: the player lets go of the old one, like the list.
    updateTrack(d.id, (t: LibraryItem) => ({ ...t, ...d, ...(meta.thumbBase64 ? { cover_hash: undefined } : {}) }));
    // The saved track into the library list from the server's answer (VIS-25), a new picture without its old address.
    mergeRow(d, !!meta.thumbBase64);
    toastInfo(rebuild ? "Saved and rebuilt" : "Changes saved");
    return true;
  } catch (e) {
    toastFail("Could not save this track", "Edit save failed", e);
    useEditTrack.setState({ saving: false });
    return false;
  }
}
