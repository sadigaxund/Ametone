import { sourceSearch } from "@/api";
import { useConfig } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { useSource } from "@/stores/downloadSource";
import { busy, openLink } from "./actions";
import { keepSearch } from "./keptSearch";

/** A link (to hand to the source plugins) rather than search terms: a scheme, or a host with a path. */
export const looksLikeLink = (s: string) => /^[a-z][\w+.-]*:\/\//i.test(s) || /^[\w-]+(\.[\w-]+)+\/\S*$/.test(s);

async function keywordSearch(q: string) {
  useSource.getState().patch({ results: [], noResults: "", dropHidden: true });
  busy(true);
  try {
    const data = await sourceSearch(q, useSource.getState().searchSource || undefined);
    const results = data.results || [];
    useSource.getState().patch({ results, noResults: results.length ? "" : q });
    keepSearch(results.length ? { text: q, results } : null);
  } catch (e) {
    toastFail("The search did not work", "Keyword search failed", e);
  } finally {
    busy(false);
  }
}

/** The search field changed: emptied (nothing open in the editor), Files and the page-wide drop come back. */
export function typeSearch(text: string) {
  const src = useSource.getState();
  if (text.trim() || src.loaded) src.patch({ urlText: text });
  else {
    keepSearch(null);
    src.patch({ urlText: text, results: [], noResults: "", listing: false, dropHidden: false });
  }
}

/** The Find button / Enter: a link resolves, anything else is a search (when a source can search). */
export function submitSearch() {
  const q = useSource.getState().urlText.trim();
  if (!q) {
    toastError("Paste a link or type search terms");
    return;
  }
  if (looksLikeLink(q)) {
    keepSearch(null);
    return openLink(q);
  }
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
