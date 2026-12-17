import { openShareLink } from "@/app/openLinks";
import { useImportPrefs } from "@/stores/importPrefs";
import { searchSource, sourceItems, sourceKind, sourceSearch, uploadSource, type SourceSearchResult } from "@/api";
import { ApiError } from "@/api/client";
import { hasFeature } from "@/api/compat";
import { useConfig } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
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

let linkSeq = 0;

/** Resolve a link through its source plugin. The editor opens at once and fills in when the plugin answers, keeping what
 *  was typed. A link to several shows its tracks as results; a failure goes back to the search with the link. */
export async function runSearch(url: string) {
  if (openShareLink(url)) return; // someone's Ametone share link: its guest page in the Library
  resetToSearch();
  const id = ++linkSeq;
  const mine = () => id === linkSeq;
  // An address that names a list stays in the search with loading rows; any other opens the editor at once.
  const isList = (await linkKind(url)) === "list";
  if (!mine()) return;
  if (isList) useSource.getState().patch({ urlText: url, results: [], listing: true, dropHidden: true });
  else openWaiting(url);
  busy(true);
  try {
    // A link to several (an album, a playlist, a show): its tracks as results to pick, like a search.
    const list = await listResults(url);
    if (!mine()) return;
    if (list) {
      resetToSearch();
      useSource.getState().patch({ urlText: url, results: list.results, dropHidden: true });
      const n = list.results.length;
      if (list.gone) toastError("This list is private or does not exist");
      else if (!n) toastError("This list has no tracks");
      else if (list.total) toastInfo(`These are the first ${n} of ${list.total} tracks, pick the ones you want`);
      else toastInfo(n === 1 ? "This link holds 1 track" : `This link holds ${n} tracks, pick the ones you want`);
      return;
    }
    if (isList) openWaiting(url);
    const data = await searchSource(url);
    if (!mine()) return;
    const before = useMeta.getState();
    usePipeline.getState().reset();
    onSourceReady(data, { url });
    const typed: Partial<typeof before> = {};
    if (before.title) typed.title = before.title;
    if (before.subtitle) typed.subtitle = before.subtitle;
    if (before.artists.length) typed.artists = before.artists;
    if (before.albums.length) typed.albums = before.albums;
    if (before.genres.length) typed.genres = before.genres;
    if (before.year) typed.year = before.year;
    if (Object.keys(typed).length) useMeta.getState().patch(typed);
  } catch (err) {
    if (!mine()) return;
    resetToSearch();
    useSource.getState().patch({ urlText: url });
    toastFail("Could not open this link", "Search link failed", err);
  } finally {
    if (mine()) busy(false);
  }
}

/** The editor, open while the link is looked up. */
function openWaiting(url: string) {
  useSource.getState().patch({ urlText: url, results: [], listing: false, loaded: true, dropHidden: true, srcLabel: "Link", canPreview: false, limitReason: "Looking up the link" });
  const pl = usePipeline.getState();
  pl.show();
  pl.patch({ cache: "active" });
  pl.progress(0, "Looking up the link");
}

/** What the link's address names, by its plugin's optional `is_list`; "" when unknown or the server is older. */
async function linkKind(url: string): Promise<string> {
  const cfg = useConfig.getState().config;
  if (!hasFeature(cfg, "source-kind") || !cfg?.sources?.some((s) => s.lists)) return "";
  try {
    return (await sourceKind(url)).kind;
  } catch {
    return "";
  }
}

/** The tracks of a link to several, or null when it names one (or nothing lists it). `gone`: private or deleted. */
async function listResults(url: string): Promise<{ results: SourceSearchResult[]; total?: number; gone?: boolean } | null> {
  const cfg = useConfig.getState().config;
  if (!hasFeature(cfg, "source-items") || !cfg?.sources?.some((s) => s.items)) return null;
  try {
    const { results, total } = await sourceItems(url);
    return results && { results, total };
  } catch (e) {
    return e instanceof ApiError && e.status === 410 ? { results: [], gone: true } : null;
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
    toastFail("The search did not work", "Keyword search failed", e);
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
    toastError("No installed source can search, paste a link instead");
    return;
  }
  // The picked source takes links only (Spotify): search with one that can, instead of the server's bare "has no
  // search".
  const picked = sources.find((s) => s.id === useSource.getState().searchSource) ?? sources[0];
  if (picked && !picked.search) {
    const other = sources.find((s) => s.search)!;
    useSource.getState().patch({ searchSource: other.id });
    toastInfo("That source takes links only, searching another one");
  }
  void keywordSearch(q);
}

let importSeq = 0;
let importCtl: AbortController | null = null;

/** Stop the file on its way up (Cancel, New, a newer pick): its late answer is dropped. */
export function cancelUpload() {
  importSeq++;
  importCtl?.abort();
  importCtl = null;
}

/** Open a picked file at once (docs/spec/import.md IMP-66): the editor shows with the title from the file name and
 *  the bar's first stage fills while the file goes up; `getFile` may itself take time (a phone file is read first). */
export async function openFileAtOnce(name: string, getFile: () => Promise<File>) {
  const origin = useImportPrefs.getState().origin; // set by the caller: the desktop app can delete the original later
  resetToSearch(); // also cancels an import still on its way
  useImportPrefs.setState({ origin });
  const id = ++importSeq;
  const ctl = (importCtl = new AbortController());
  const mine = () => id === importSeq;
  const ext = /\.([^.]+)$/.exec(name)?.[1] ?? "file";
  const typed = name.replace(/\.[^.]+$/, "");
  const pl = usePipeline.getState();
  pl.show();
  pl.patch({ cache: "active" });
  pl.progress(0, "Uploading 0%");
  useMeta.getState().patch({ title: typed });
  useSource.getState().patch({
    loaded: true, uploadPct: 0, srcLabel: ext.toUpperCase(), dropHidden: true, canPreview: false, limitReason: "Waiting for the file",
  });
  const fail = (e: unknown) => {
    if (!mine()) return;
    resetToSearch();
    if (!(e instanceof DOMException && e.name === "AbortError")) toastFail("The upload did not work", "Upload failed", e);
  };
  try {
    const file = await getFile();
    if (!mine()) return;
    const info = await uploadSource(file, {
      signal: ctl.signal,
      onProgress: (sent, total) => {
        if (!mine()) return;
        const p = total ? Math.min(100, Math.round((sent / total) * 100)) : 0;
        useSource.getState().patch({ uploadPct: p });
        usePipeline.getState().progress(p / 2, `Uploading ${p}%`);
      },
    });
    if (!mine()) return;
    importCtl = null;
    // Details typed while it went up stay; only fields still as they were come from the file's tags.
    const before = useMeta.getState();
    onSourceReady(info, { isUpload: true });
    useSource.getState().patch({ uploadPct: null });
    usePipeline.getState().reset();
    const after = useMeta.getState();
    const back: Partial<typeof before> = {};
    if (before.title !== typed) back.title = before.title;
    if (before.subtitle) back.subtitle = before.subtitle;
    if (before.artists.length) back.artists = before.artists;
    if (before.albums.length) back.albums = before.albums;
    if (before.genres.length) back.genres = before.genres;
    if (before.year) back.year = before.year;
    if (before.tags.length) back.tags = before.tags;
    if (before.thumbBase64) Object.assign(back, { thumbBase64: before.thumbBase64, thumbSrc: before.thumbSrc });
    if (Object.keys(back).length) after.patch(back);
  } catch (e) {
    fail(e);
  }
}

/** Use a local audio file. */
export const uploadLocalFile = (file: File | undefined) => (file ? openFileAtOnce(file.name, async () => file) : Promise.resolve());

/** New: reset the form in place (a reload would land on Library in server-save mode). */
export function resetToSearch() {
  linkSeq++; // a link still being looked up is dropped
  cancelUpload();
  stopPlayback();
  stopCachePoll();
  stopSavePoll();
  invalidateSilence();
  resetPreviewSession();
  const { searchSource: picked } = useSource.getState();
  useSource.getState().reset();
  useSource.getState().patch({ focusRequest: true, searchSource: picked }); // the next import is likely from there too
  useImportPrefs.setState({ origin: [] }); // a new start: nothing open came from this phone
  useMeta.getState().resetFields();
  usePreview.getState().reset();
  usePipeline.getState().reset();
}
