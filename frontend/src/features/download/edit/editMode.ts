// Import's edit mode (docs/plan.md 15.2, owner 2026-12-04: one editor everywhere): Edit on a library track opens it
// in Import, from its archived original. New becomes Cancel and Download becomes Save Changes; Import's own work is
// set aside and comes back afterwards. Save Changes writes the details, and rebuilds the file in place only when the
// effects or the cut changed (never a sibling track).
import { coverUrl, editSource, getTrack, patchTrack, reprocessTrack, type LibraryItem, type LibraryItemDetail } from "@/api";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { libraryKey } from "@/features/library/data";
import { metaFrom, toPatch } from "@/features/library/edit/draft";
import { stateFromTrack } from "@/features/library/edit/fxSwap";
import { updateTrack } from "@/features/player";
import { useEditTrack } from "@/stores/editTrack";
import { useEffects } from "@/stores/downloadEffects";
import { useMeta } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { usePreview } from "@/stores/previewStore";
import { currentFx } from "../preview/mixFx";
import { applyRange, initRange, invalidateSilence, loadBars, resetPreviewSession, stopPlayback } from "../preview/controller";
import { onSourceReady } from "../source/hydrate";

type Plain<T> = { [K in keyof T as T[K] extends (...a: never[]) => unknown ? never : K]: T[K] };
const plain = <T extends object>(s: T) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== "function")) as Plain<T>;

/** Import's work while a track is being edited. */
let aside: null | {
  source: ReturnType<typeof plain<ReturnType<typeof useSource.getState>>>;
  meta: ReturnType<typeof plain<ReturnType<typeof useMeta.getState>>>;
  effects: ReturnType<typeof plain<ReturnType<typeof useEffects.getState>>>;
  range: { duration: number; start: number; end: number };
} = null;

const cutOf = (): [number, number] => {
  const p = usePreview.getState();
  return [p.start, p.end];
};

/** Load a library track into Import. Resolves false when it could not (the caller stays where it is). */
export async function openInImport(id: number, back: string): Promise<boolean> {
  let detail: LibraryItemDetail, src: Awaited<ReturnType<typeof editSource>>;
  try {
    [detail, src] = await Promise.all([getTrack(id), editSource(id)]);
  } catch (e) {
    toastError(`Could not open the track: ${e instanceof Error ? e.message : "failed"}`);
    return false;
  }
  stopPlayback();
  if (!useEditTrack.getState().editing) {
    const p = usePreview.getState();
    aside = { source: plain(useSource.getState()), meta: plain(useMeta.getState()), effects: plain(useEffects.getState()), range: { duration: p.duration, start: p.start, end: p.end } };
  }
  onSourceReady(src, { isUpload: true });
  const cover = coverUrl(detail.id, detail.updated_at);
  const m = metaFrom(detail, cover);
  useMeta.getState().patch({
    title: m.title, subtitle: m.subtitle, artists: m.artists, albums: m.albums, genres: m.genres, year: m.year,
    tags: m.tags, thumbSrc: cover, thumbBase64: null, fnameCustomOn: false, fnameCustom: "",
  });
  useEffects.getState().patch(stateFromTrack(detail.effects));
  // The track's own cut wins: the silence check Import starts for every new source would land later and move the
  // handles to the original's silence edges (owner, 2026-12-07: a 31 min original cut to 8 min opened as 0:00-31:57).
  invalidateSilence();
  if (src.start_time != null || src.end_time != null) applyRange(src.start_time ?? 0, src.end_time ?? src.duration);
  useEditTrack.setState({ editing: { detail, hasOriginal: src.has_original, baseFx: JSON.stringify(currentFx()), baseCut: cutOf(), back } });
  if (!src.has_original) toastInfo("Effects are already in this file", "Its details can change. New effects or a cut need the original, which was not kept.");
  return true;
}

/** Leave edit mode: Import's own work comes back as it was. */
export function leaveEdit() {
  stopPlayback();
  useEditTrack.setState({ editing: null, saving: false });
  const a = aside;
  aside = null;
  usePreview.getState().reset();
  if (!a) {
    useSource.getState().reset();
    return;
  }
  useSource.getState().patch(a.source);
  useMeta.getState().patch(a.meta);
  useEffects.getState().patch(a.effects);
  if (a.source.loaded) {
    resetPreviewSession();
    initRange(a.range.duration);
    applyRange(a.range.start, a.range.end);
    void loadBars();
  }
}

/** Save Changes: the details, then a rebuild in place when the effects or the cut changed. */
export async function saveEdit(): Promise<boolean> {
  const ed = useEditTrack.getState().editing;
  if (!ed) return false;
  useEditTrack.setState({ saving: true });
  try {
    const meta = useMeta.getState();
    let d = await patchTrack(ed.detail.id, toPatch({ ...meta, coverSrc: meta.thumbSrc, coverBase64: meta.thumbBase64 }, meta.delimiter));
    const fx = currentFx(), [start, end] = cutOf(), dur = usePreview.getState().duration;
    const rebuild = ed.hasOriginal && (JSON.stringify(fx) !== ed.baseFx || start !== ed.baseCut[0] || end !== ed.baseCut[1]);
    if (rebuild) {
      d = await reprocessTrack(ed.detail.id, { fx, start_time: start > 0.05 ? start : null, end_time: end < dur - 0.05 ? end : null });
    }
    updateTrack(d.id, (t: LibraryItem) => ({ ...t, ...d }));
    await queryClient.invalidateQueries({ queryKey: libraryKey });
    toastInfo(rebuild ? "Saved and rebuilt" : "Changes saved");
    return true;
  } catch (e) {
    toastError(`Save failed: ${e instanceof Error ? e.message : "failed"}`);
    useEditTrack.setState({ saving: false });
    return false;
  }
}
