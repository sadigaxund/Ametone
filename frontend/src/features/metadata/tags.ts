// Custom-tag rows shared by the Download form and the library editor.
export interface TagRow {
  id: number;
  key: string;
  values: string[];
}

let rowSeq = 0;
export const newTagRow = (key = "", values: string[] = []): TagRow => ({ id: ++rowSeq, key, values });

/** Tracks saved without a separator of their own: `|` or `;`, never a comma (commas live inside names, e.g.
 *  "Six Sonatas for Solo Violin, Op. 27"; owner, 2026-12-07). */
const VALUE_SPLIT = /[|;]/;

/** A stored value split on the track's own separator. */
export const tokensOf = (v: string | string[] | null | undefined, delimiter?: string | null): string[] =>
  (Array.isArray(v) ? v : String(v ?? "").split(delimiter || VALUE_SPLIT)).map((s) => s.trim()).filter(Boolean);

/** Rows from a track's `custom_fields` map (`delimiter`: the one the track was saved with). */
export const rowsFromFields = (fields: Record<string, string | string[]> | undefined, delimiter?: string | null): TagRow[] =>
  Object.entries(fields ?? {}).map(([k, v]) => newTagRow(k, tokensOf(v, delimiter)));

/** `[{key, value}]` for the API: rows with an empty key or no values are dropped; values join on the separator. */
export function rowsToTags(rows: readonly TagRow[], delimiter: string): { key: string; value: string }[] {
  const delim = delimiter || ";";
  return rows.filter((t) => t.key.trim() && t.values.length).map((t) => ({ key: t.key.trim(), value: t.values.join(delim) }));
}
