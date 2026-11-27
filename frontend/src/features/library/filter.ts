// Filter / sort engine over the one `GET /library` payload (legacy library.js `fieldText` ... `applySort`).
import type { LibraryItem, PlaylistFilter } from "@/api";

export const DEFAULT_SORT = "created_at";
/** Pseudo sort field of a manual playlist: the order of its `track_ids`. */
export const PLAYLIST_ORDER = "playlist_order";

export const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: "created_at", label: "Date added" },
  { value: "title", label: "Title" },
  { value: "artist", label: "Artist" },
  { value: "album", label: "Album" },
  { value: "year", label: "Year" },
  { value: "duration", label: "Duration" },
  { value: "play_count", label: "Plays" },
  { value: "last_played", label: "Last played" },
];

const customValue = (it: LibraryItem, key: string): string => {
  const v = it.custom_fields?.[key];
  return Array.isArray(v) ? v.join(" ") : (v ?? "");
};

export function fieldText(it: LibraryItem, field: string): string {
  switch (field) {
    case "title": return it.title || "";
    case "artist": return (it.artists || []).join(" ");
    case "genre": return (it.genres || []).join(" ");
    case "album": return (it.albums?.length ? it.albums : [it.album || ""]).join(" ");
    case "year": return it.year != null ? String(it.year) : "";
    case "duration": return it.duration != null ? String(it.duration) : "";
    case "created_at": return it.created_at || "";
    case "play_count": return it.play_count != null ? String(it.play_count) : "0";
    case "last_played": return it.last_played || "";
    case "favorite": return it.favorite ? "true" : "";
    case "composer": return customValue(it, "Composer") || customValue(it, "composer");
    default: return customValue(it, field);
  }
}

const BASE_FIELDS = ["title", "artist", "genre", "album", "year", "composer", "favorite"];

/** Built-in filter fields plus every custom key in the library (case-insensitive de-dupe). */
export function fieldOptions(items: LibraryItem[]): string[] {
  const seen = new Set(BASE_FIELDS.map((f) => f.toLowerCase()));
  const fields = [...BASE_FIELDS];
  for (const it of items) {
    for (const k of Object.keys(it.custom_fields || {})) {
      if (!seen.has(k.toLowerCase())) {
        seen.add(k.toLowerCase());
        fields.push(k);
      }
    }
  }
  return fields;
}

export const fieldLabel = (f: string) => f.charAt(0).toUpperCase() + f.slice(1);

/** AND of case-insensitive substring matches. */
export function passesChips(it: LibraryItem, chips: readonly PlaylistFilter[] | undefined): boolean {
  return (chips ?? []).every((f) => fieldText(it, f.field).toLowerCase().includes(String(f.value).toLowerCase()));
}

export function applyFilters(items: LibraryItem[], q: { search: string; favOnly: boolean; filters: PlaylistFilter[] }) {
  const needle = q.search.toLowerCase();
  return items.filter((it) => {
    if (q.favOnly && !it.favorite) return false;
    if (needle) {
      const hay = [it.title, (it.artists || []).join(" "), (it.genres || []).join(" "), it.album].join(" ").toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return passesChips(it, q.filters);
  });
}

export function applySort(items: LibraryItem[], field: string, dir: 1 | -1): LibraryItem[] {
  const numeric = field === "year" || field === "duration" || field === "play_count";
  return items.slice().sort((a, b) => {
    const va = fieldText(a, field);
    const vb = fieldText(b, field);
    if (numeric) return ((parseFloat(va) || 0) - (parseFloat(vb) || 0)) * dir;
    return va.localeCompare(vb) * dir;
  });
}

export const trackKey = (it: Pick<LibraryItem, "track_id" | "youtube_id">) => it.track_id || it.youtube_id;

export function fmtDuration(seconds: number | null | undefined): string {
  if (!seconds && seconds !== 0) return "";
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Legacy row tooltip: "Added YYYY-MM-DD · N plays · Last played YYYY-MM-DD". */
export function statsTooltip(it: LibraryItem): string {
  const bits: string[] = [];
  if (it.created_at) bits.push(`Added ${String(it.created_at).slice(0, 10)}`);
  const n = it.play_count || 0;
  bits.push(`${n} play${n === 1 ? "" : "s"}`);
  if (it.last_played) bits.push(`Last played ${String(it.last_played).slice(0, 10)}`);
  return bits.join("  ·  ");
}
