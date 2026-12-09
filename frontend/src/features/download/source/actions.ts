import { openShareLink } from "@/app/openLinks";
import { useImportPrefs } from "@/stores/importPrefs";
import { searchSource, sourceSearch, uploadSource } from "@/api";
import { useConfig } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { useMeta } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { usePipeline } from "@/stores/pipelineStore";
import { usePreview } from "@/stores/previewStore";
import { stopCachePoll } from "../pipeline/cachePoll";
import { stopSavePoll } from "../pipeline/saveFlow";
import { invalidateSilence, resetPreviewSession, stopPlayback } from "../preview/controller";
import { onSourceReady } from "./hydrate";

/** A link (to hand to the source plugins) rather than search terms: a scheme, or a host with a path. */
const looksLikeLink = (s: string) => /^[a-z][\w+.-]*:\/\//i.test(s) || /^[\w-]+(\.[\w-]+)+\/\S*$/.test(s);
const busy = (b: boolean) => useSource.getState().patch({ busy: b });

/** Resolve a link through its source plugin; `/search` also starts the background pre-cache server-side. */
export async function runSearch(url: string) {
  if (openShareLink(url)) return; // someone's Ametone share link: its guest page in the Library (docs/plan.md 26)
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
    const data = await sourceSearch(q, useSource.getState().searchSource || undefined);
    const results = data.results || [];
    if (!results.length) toastError("No results");
    useSource.getState().patch({ results });
  } catch (e) {
    toastError(e instanceof Error ? e.message : "Search failed");
  } finally {
    busy(false);
  }
}

/** The Find button / Enter: a link resolves, anything else is a search (when a source can search). */
export function submitSearch() {
  const q = useSource.getState().urlText.trim();
  if (!q) {
    toastError("Paste a link or type search terms");
    return;
  }
  if (looksLikeLink(q)) return void runSearch(q);
  const sources = useConfig.getState().config?.sources ?? [];
  if (!sources.some((s) => s.search)) {
    toastError("No installed source can search. Paste a link instead.");
    return;
  }
  // The picked source takes links only (Spotify): search with one that can, instead of the server's bare "has no
  // search" (owner, 2026-12-06).
  const picked = sources.find((s) => s.id === useSource.getState().searchSource) ?? sources[0];
  if (picked && !picked.search) {
    const other = sources.find((s) => s.search)!;
    useSource.getState().patch({ searchSource: other.id });
    toastInfo(`${picked.name} takes links only`, `Searching ${other.name} instead.`);
  }
  void keywordSearch(q);
}

/** Use a local audio file. */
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
  stopCachePoll();
  stopSavePoll();
  invalidateSilence();
  resetPreviewSession();
  useSource.getState().reset();
  useSource.getState().patch({ focusRequest: true });
  useImportPrefs.setState({ origin: [] }); // a new start: nothing open came from this phone
  useMeta.getState().resetFields();
  usePreview.getState().reset();
  usePipeline.getState().reset();
}
