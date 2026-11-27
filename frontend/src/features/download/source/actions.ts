import { searchSource, uploadSource, ytSearch } from "@/api";
import { toastError } from "@/app/toast";
import { useMeta } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { useMixer } from "@/stores/mixerStore";
import { usePipeline } from "@/stores/pipelineStore";
import { usePreview } from "@/stores/previewStore";
import { clearMixes } from "../mixer/mixOps";
import { stopCachePoll } from "../pipeline/cachePoll";
import { stopSavePoll } from "../pipeline/saveFlow";
import { invalidateSilence, resetPreviewSession, stopPlayback } from "../preview/controller";
import { onSourceReady } from "./hydrate";

const looksLikeYouTube = (s: string) => /(?:youtube\.com|youtu\.be)/i.test(s);
const busy = (b: boolean) => useSource.getState().patch({ busy: b });

/** Resolve a YouTube URL; `/search` also starts the background pre-cache server-side. */
export async function runSearch(url: string) {
  useSource.getState().patch({ urlText: url, results: [] }); // the field only; downstream reads `url` (set by onSourceReady)
  busy(true);
  try {
    const data = await searchSource(url);
    onSourceReady(data, { url });
  } catch (err) {
    toastError(err instanceof Error ? err.message : String(err));
  } finally {
    busy(false);
  }
}

async function keywordSearch(q: string) {
  useSource.getState().patch({ results: [], dropHidden: true });
  busy(true);
  try {
    const data = await ytSearch(q);
    const results = data.results || [];
    if (!results.length) toastError("No results");
    useSource.getState().patch({ results });
  } catch (e) {
    toastError(e instanceof Error ? e.message : "Search failed");
  } finally {
    busy(false);
  }
}

/** The Search button / Enter: a YouTube URL resolves, anything else is a keyword search. */
export function submitSearch() {
  const q = useSource.getState().urlText.trim();
  if (!q) {
    toastError("Enter a YouTube URL or search terms");
    return;
  }
  if (looksLikeYouTube(q)) void runSearch(q);
  else void keywordSearch(q);
}

/** Use a local audio file instead of YouTube. */
export async function uploadLocalFile(file: File | undefined) {
  if (!file) return;
  useSource.getState().patch({ results: [] });
  busy(true);
  try {
    onSourceReady(await uploadSource(file), { isUpload: true });
  } catch (e) {
    toastError(e instanceof Error ? e.message : "Upload failed");
  } finally {
    busy(false);
  }
}

/** New: reset the form in place (a reload would land on Library in server-save mode). */
export function resetToSearch() {
  stopPlayback();
  clearMixes(); // before the source resets: each mix's render is cancelled server-side
  stopCachePoll();
  stopSavePoll();
  invalidateSilence();
  resetPreviewSession();
  useSource.getState().reset();
  useSource.getState().patch({ focusRequest: true });
  useMeta.getState().resetFields();
  useMixer.getState().clear();
  usePreview.getState().reset();
  usePipeline.getState().reset();
}
