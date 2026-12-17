import type { SourceSearchResult } from "@/api";

let kept: { text: string; results: SourceSearchResult[] } | null = null;

/** The last search and its results, back after New (a result opened from it clears them in the editor). */
export const keepSearch = (v: typeof kept) => void (kept = v);
export const keptSearch = () => kept;
