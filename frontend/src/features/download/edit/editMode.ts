// Import's edit mode (docs/plan.md 15.2, owner 2026-12-04: one editor everywhere): Edit on a library track opens it
// in Import, from its archived original. New becomes Cancel and Download becomes Save Changes; Import's own work is
// set aside and comes back afterwards. Save Changes writes the details, and rebuilds the file in place only when the
// effects or the cut changed (never a sibling track).
import { coverUrl, editSource, getTrack, patchTrack, reprocessTrack, type LibraryItem, type LibraryItemDetail } from "@/api";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { metaFrom, toPatch } from "@/features/library/edit/draft";
import { stateFromTrack } from "@/features/library/edit/fxSwap";
import { mergeRow } from "@/features/library/rows";
import { updateTrack } from "@/features/player";
import { useEditTrack } from "@/stores/editTrack";
import { usePipeline } from "@/stores/pipelineStore";
import { queryClient } from "@/app/queryClient";
import { navigate } from "@/app/router";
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

let openSeq = 0;

function setAside() {
  if (useEditTrack.getState().editing) return;
  const p = usePreview.getState();
  aside = { source: plain(useSource.getState()), meta: plain(useMeta.getState()), effects: plain(useEffects.getState()), range: { duration: p.duration, start: p.start, end: p.end } };
}

/** The track's original and full details in Import (the editor may be open already, from the library row). */
function fill(detail: LibraryItemDetail, src: Awaited<ReturnType<typeof editSource>>, back: string, typed?: Partial<ReturnType<typeof useMeta.getState>>) {
  onSourceReady(src, { isUpload: true });
  const cover = coverUrl(detail.id, detail.updated_at);
  const m = metaFrom(detail, cover);
  useMeta.getState().patch({
    title: m.title, subtitle: m.subtitle, artists: m.artists, albums: m.albums, genres: m.genres, year: m.year,
    tags: m.tags, thumbSrc: cover, thumbBase64: null, fnameCustomOn: false, fnameCustom: "",
    ...typed, // what was typed while the original loaded stays
  });
  useEffects.getState().patch(stateFromTrack(detail.effects));
  // The track's own cut wins: the silence check Import starts for every new source would land later and move the
  // handles to the original's silence edges (owner, 2026-12-07: a 31 min original cut to 8 min opened as 0:00-31:57).
  invalidateSilence();
  if (src.start_time != null || src.end_time != null) applyRange(src.start_time ?? 0, src.end_time ?? src.duration);
  useEditTrack.setState({ editing: { detail, hasOriginal: src.has_original, baseFx: JSON.stringify(currentFx()), baseCut: cutOf(), back } });
  if (!src.has_original) toastInfo("This file has no original, so only its details can change");
}

/**
 * Load a library track into Import. With its row in the library list (the usual case) the editor opens at once with
 * the row's details while the original loads behind it ("Loading the original", Save waits; owner 2026-12-11, VIS-25,
 * like a picked file, IMP-66); a failure goes back to where Edit was pressed. Without the row it waits as before.
 * Resolves false when it could not open at all (the caller stays where it is).
 */
export async function openInImport(id: number, back: string): Promise<boolean> {
  const seq = ++openSeq;
  const row = queryClient.getQueryData<{ items: LibraryItem[] }>(["library"])?.items.find((t) => t.id === id);
  if (!row) {
    let detail: LibraryItemDetail, src: Awaited<ReturnType<typeof editSource>>;
    try {
      [detail, src] = await Promise.all([getTrack(id), editSource(id)]);
    } catch (e) {
      toastFail("Could not open this track", "Open in Import failed", e);
      return false;
    }
    stopPlayback();
    setAside();
    fill(detail, src, back);
    return true;
  }
  stopPlayback();
  setAside();
  const early = { ...row, effects: {} } as LibraryItemDetail;
  const m = metaFrom(early, coverUrl(row.id, row.updated_at));
  usePreview.getState().reset();
  invalidateSilence();
  useSource.getState().reset();
  useSource.getState().patch({ loaded: true, dropHidden: true, srcLabel: "Library", canPreview: false, limitReason: "Loading the original", duration: row.duration });
  const shown = { title: m.title, subtitle: m.subtitle, artists: m.artists, albums: m.albums, genres: m.genres, year: m.year, tags: m.tags };
  useMeta.getState().patch({ ...shown, thumbSrc: m.coverSrc, thumbBase64: null, fnameCustomOn: false, fnameCustom: "" });
  useEditTrack.setState({ editing: { detail: early, hasOriginal: false, baseFx: "", baseCut: [0, 0], back, loading: true } });
  initRange(row.duration); // its length at once
  // What it waits for, where a picked file says "Uploading" (the bar's status).
  const pl = usePipeline.getState();
  pl.show();
  pl.patch({ cache: "active" });
  pl.progress(0, "Loading the original");
  void Promise.all([getTrack(id), editSource(id)]).then(
    ([detail, src]) => {
      if (seq !== openSeq || useEditTrack.getState().editing?.detail.id !== id) return; // cancelled or another track
      // Fields typed while it loaded (they differ from the row's) stay.
      const now = useMeta.getState();
      const typed = Object.fromEntries(Object.entries(shown).filter(([k, v]) => JSON.stringify(now[k as keyof typeof now]) !== JSON.stringify(v)).map(([k]) => [k, now[k as keyof typeof now]]));
      usePipeline.getState().reset();
      fill(detail, src, back, typed);
    },
    (e: unknown) => {
      if (seq !== openSeq || useEditTrack.getState().editing?.detail.id !== id) return;
      usePipeline.getState().reset();
      leaveEdit();
      navigate(back);
      toastFail("Could not open this track", "Open in Import failed", e);
    },
  );
  return true;
}

/** Leave edit mode: Import's own work comes back as it was. */
export function leaveEdit() {
  stopPlayback();
  if (useEditTrack.getState().editing?.loading) usePipeline.getState().reset(); // left while the original loaded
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
