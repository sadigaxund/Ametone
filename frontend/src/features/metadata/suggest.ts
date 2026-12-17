import { getSuggestions, type SuggestField } from "@/api";
/** Async suggestion source shared by TagInput and AutocompleteInput. */
export type SuggestFn = (query: string) => Promise<string[]>;
import { ARTISTS_KEY, GENRES_KEY, loadHistory } from "./history";
import { GENRE_SEED } from "./genres";

/** Preset custom-tag keys, offered alongside keys already in the library. */
export const PRESET_TAG_KEYS = ["Emotion", "Mood", "Language", "BPM", "Key", "Rating", "Composer", "Instrument", "Occasion", "Energy"];

async function remote(q: { field?: SuggestField; kind?: "artist" | "genre"; q: string; limit?: number }): Promise<string[]> {
  try {
    return (await getSuggestions(q)).suggestions;
  } catch {
    return []; // 404 in browser-download mode / offline: local sources only
  }
}

/** Case-insensitive de-duplication, first occurrence wins. */
export function mergeUnique(...lists: string[][]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const v of list) {
      const k = (v || "").toLowerCase();
      if (v && !seen.has(k)) {
        seen.add(k);
        out.push(v);
      }
    }
  }
  return out;
}

const includes = (q: string) => (s: string) => s.toLowerCase().includes(q.toLowerCase());

/** Suggestions only while something is typed: an open list on focus covers the fields below (my-you-eye asks with ""). */
export const typedOnly = (fn: SuggestFn): SuggestFn => async (q) => (q.trim() ? fn(q) : []);

/** `/suggestions?field=<field>`; a function field is resolved per call (custom-tag values by row key). */
export const fieldSuggest = (field: string | (() => string), limit?: number): SuggestFn => async (q) => {
  const f = typeof field === "function" ? field() : field;
  return f ? remote({ field: f, q, limit }) : [];
};

export const artistSuggest: SuggestFn = async (q) => {
  const lib = await remote({ kind: "artist", q });
  return mergeUnique(lib, loadHistory(ARTISTS_KEY)).filter(includes(q)).slice(0, 12);
};

export const genreSuggest: SuggestFn = async (q) => {
  const lib = await remote({ kind: "genre", q });
  return mergeUnique(lib, loadHistory(GENRES_KEY), GENRE_SEED).filter(includes(q)).slice(0, 15);
};

/** Custom-tag keys: library keys first, then the presets that match. */
export const tagKeySuggest: SuggestFn = async (q) => {
  const lib = await remote({ field: "__keys__", q });
  const presets = PRESET_TAG_KEYS.filter(includes(q.trim()));
  return mergeUnique(lib, presets);
};
