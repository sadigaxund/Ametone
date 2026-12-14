// Browse-by grouping (legacy library.js `browseValuesFor`, `customTokens`, facet `sourceItems`).
import type { LibraryItem } from "@/api";

export const BROWSE_FIELDS: { field: string; label: string }[] = [
  { field: "album", label: "Albums" },
  { field: "artist", label: "Artists" },
  { field: "genre", label: "Genres" },
  { field: "year", label: "Years" },
];
/** Cards on the All-tracks band before "See all". */
export const BROWSE_CAP = 4;

const KIND_LABELS: Record<string, string> = { album: "Album", artist: "Artist", genre: "Genre", year: "Year" };
export const kindLabel = (field: string) => KIND_LABELS[field] ?? field;

/**
 * The built-in group of tracks without a value for a tag (owner, 2026-12-08): "No Artist", "No Album", "No Genre",
 * "No Year", last in its Browse row, shown only when such tracks exist. Not pinned, shared or given a picture.
 */
export const NONE = "__none__";
export const isNone = (value: string) => value === NONE;
/** A group's name as shown. */
export const facetName = (field: string, value: string) => (value === NONE ? `No ${kindLabel(field)}` : value);

export interface Facet {
  value: string;
  count: number;
  /** First track of the group: its cover is the fallback art. */
  coverId: number;
  updated: string;
}

/** Tokens of a custom key (case-insensitive key match), split on `|`, `,` or `;`. */
export function customTokens(it: LibraryItem, field: string): string[] {
  const cf = it.custom_fields ?? {};
  const hit = Object.keys(cf).find((k) => k.toLowerCase() === field.toLowerCase());
  if (hit === undefined) return [];
  const raw = cf[hit];
  const text = Array.isArray(raw) ? raw.join("|") : String(raw ?? "");
  return text.split(/[|,;]/).map((t) => t.trim()).filter(Boolean);
}

/** The values a track belongs to under one grouping. */
export function valuesOf(it: LibraryItem, field: string): string[] {
  switch (field) {
    case "artist": return it.artists ?? [];
    case "genre": return it.genres ?? [];
    case "album": return it.albums?.length ? it.albums : it.album ? [it.album] : [];
    case "year": return it.year != null && it.year !== "" ? [String(it.year)] : [];
    default: return customTokens(it, field);
  }
}

/** Groups sorted by track count (desc), then name; then the tracks without a value (NONE), when there are some. */
export function facetsFor(items: LibraryItem[], field: string): Facet[] {
  const map = new Map<string, Facet>();
  let none: Facet | null = null;
  for (const it of items) {
    if (!valuesOf(it, field).some((v) => String(v).trim())) {
      if (KIND_LABELS[field]) {
        none ??= { value: NONE, count: 0, coverId: it.id, updated: it.updated_at };
        none.count++;
      }
      continue;
    }
    for (const raw of valuesOf(it, field)) {
      const value = String(raw).trim();
      if (!value) continue;
      const e = map.get(value) ?? { value, count: 0, coverId: it.id, updated: it.updated_at };
      e.count++;
      map.set(value, e);
    }
  }
  const groups = [...map.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  return none ? [...groups, none] : groups;
}

export const itemsForFacet = (items: LibraryItem[], field: string, value: string) =>
  value === NONE
    ? items.filter((it) => !valuesOf(it, field).some((v) => String(v).trim()))
    : items.filter((it) => valuesOf(it, field).some((v) => String(v).trim() === value));

/** Every custom key in the library, case-insensitive de-dupe. */
export function customKeys(items: LibraryItem[]): string[] {
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const it of items) {
    for (const k of Object.keys(it.custom_fields ?? {})) {
      if (!seen.has(k.toLowerCase())) {
        seen.add(k.toLowerCase());
        keys.push(k);
      }
    }
  }
  return keys;
}
