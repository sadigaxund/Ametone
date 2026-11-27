// Batch-edit matching (legacy library.js `batchMatches` / `updateBatchPreview`).
import type { LibraryItem } from "@/api";
import { customKeys, customTokens } from "./browse/facets";

export type BatchOp = "replace_value" | "rename_key" | "delete_key";

export const BATCH_OPS: { value: BatchOp; label: string }[] = [
  { value: "replace_value", label: "Find & replace value" },
  { value: "rename_key", label: "Rename custom key" },
  { value: "delete_key", label: "Delete custom key" },
];

/** Replace: the list fields plus composer and every custom key. Key operations: custom keys only. */
export function batchFields(items: LibraryItem[], op: BatchOp): string[] {
  const keys = customKeys(items);
  if (op !== "replace_value") return keys;
  return ["artist", "genre", "album", "composer", ...keys.filter((k) => k.toLowerCase() !== "composer")];
}

const hasKey = (it: LibraryItem, key: string) => Object.keys(it.custom_fields ?? {}).some((k) => k.toLowerCase() === key.toLowerCase());

/** Tracks the operation would touch: exact case-insensitive token match, or tracks having the key. */
export function affectedCount(items: LibraryItem[], op: BatchOp, field: string, match: string): number {
  if (!field) return 0;
  if (op !== "replace_value") return items.filter((it) => hasKey(it, field)).length;
  const m = match.trim().toLowerCase();
  if (!m) return 0;
  const lists: Record<string, (it: LibraryItem) => string[]> = {
    artist: (it) => it.artists ?? [],
    genre: (it) => it.genres ?? [],
    album: (it) => (it.albums?.length ? it.albums : it.album ? [it.album] : []),
  };
  const tokens = lists[field] ?? ((it: LibraryItem) => customTokens(it, field));
  return items.filter((it) => tokens(it).some((t) => t.trim().toLowerCase() === m)).length;
}

export const plural = (n: number) => `${n} track${n === 1 ? "" : "s"}`;

export const VERBS: Record<BatchOp, string> = {
  delete_key: "Delete key from",
  rename_key: "Rename key on",
  replace_value: "Replace value on",
};
