// Browse-by grouping: the values of a field and the tracks of a value.
import type { LibraryItem } from "@/api";
import { tokensOf } from "@/features/metadata/tags";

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

/** The group of tracks without a value ("No Artist", "No Album"), last in its row and only when there are some.
 *  It cannot be pinned, shared or given a picture. */
export const NONE = "__none__";
export const isNone = (value: string) => value === NONE;
/** A group's name as shown. */
export const facetName = (field: string, value: string) => (value === NONE ? `No ${kindLabel(field)}` : value);

export interface Facet {
  value: string;
  count: number;
  /** First track of the group: its cover is the fallback art; 0 for a group without tracks. */
  coverId: number;
  updated: string;
}

/** Values of a custom key (case-insensitive key match), split at the track's own separator. */
export function customTokens(it: LibraryItem, field: string): string[] {
  const cf = it.custom_fields ?? {};
  const hit = Object.keys(cf).find((k) => k.toLowerCase() === field.toLowerCase());
  return hit === undefined ? [] : tokensOf(cf[hit], it.delimiter);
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

/** The pinned groups first, in the sidebar's order; the rest as they were. */
export function pinnedFirst(groups: Facet[], field: string, pins: { field: string; value: string }[]): Facet[] {
  const at = new Map(pins.filter((p) => p.field === field).map((p, i) => [p.value, i]));
  if (!at.size) return groups;
  const pinned = groups.filter((g) => at.has(g.value)).sort((a, b) => at.get(a.value)! - at.get(b.value)!);
  return [...pinned, ...groups.filter((g) => !at.has(g.value))];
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
