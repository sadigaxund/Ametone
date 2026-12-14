// Batch-edit matching (legacy library.js `batchMatches` / `updateBatchPreview`).
import type { LibraryItem } from "@/api";
import { customKeys, customTokens } from "./browse/facets";

export type BatchOp = "replace_value" | "remove_value" | "rename_key" | "delete_key";
/** Operations on a field's values (the rest work on custom keys). */
export const valueOp = (op: BatchOp) => op === "replace_value" || op === "remove_value";

export const BATCH_OPS: { value: BatchOp; label: string }[] = [
  { value: "replace_value", label: "Replace" },
  { value: "remove_value", label: "Remove" },
  { value: "rename_key", label: "Rename Key" },
  { value: "delete_key", label: "Delete Key" },
];

/** The built-in fields Replace works on: one value each (the whole value matches), then the lists. */
export const SINGLE_FIELDS = ["title", "subtitle", "year"];
export const BUILT_IN_FIELDS = [...SINGLE_FIELDS, "artist", "genre", "album", "composer"];

/** Replace: the built-in fields and every custom key. Key operations: custom keys only. */
export function batchFields(items: LibraryItem[], op: BatchOp): string[] {
  const keys = customKeys(items);
  if (!valueOp(op)) return keys;
  // A title is never removed (every track keeps one).
  const builtIn = op === "remove_value" ? BUILT_IN_FIELDS.filter((f) => f !== "title") : BUILT_IN_FIELDS;
  return [...builtIn, ...keys.filter((k) => k.toLowerCase() !== "composer")];
}

const hasKey = (it: LibraryItem, key: string) => Object.keys(it.custom_fields ?? {}).some((k) => k.toLowerCase() === key.toLowerCase());

/** Tracks the operation would touch: exact case-insensitive token match, or tracks having the key. */
export function affectedItems(items: LibraryItem[], op: BatchOp, field: string, match: string): LibraryItem[] {
  if (!field) return [];
  if (!valueOp(op)) return items.filter((it) => hasKey(it, field));
  const m = match.trim().toLowerCase();
  if (!m) return [];
  const lists: Record<string, (it: LibraryItem) => string[]> = {
    title: (it) => [it.title || ""],
    subtitle: (it) => [it.subtitle || ""],
    year: (it) => [it.year != null ? String(it.year) : ""],
    artist: (it) => it.artists ?? [],
    genre: (it) => it.genres ?? [],
    album: (it) => (it.albums?.length ? it.albums : it.album ? [it.album] : []),
  };
  const tokens = lists[field] ?? ((it: LibraryItem) => customTokens(it, field));
  return items.filter((it) => tokens(it).some((t) => t.trim().toLowerCase() === m));
}

export const plural = (n: number) => `${n} track${n === 1 ? "" : "s"}`;
