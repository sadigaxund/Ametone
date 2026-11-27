// Custom-tag rows shared by the Download form and the library editor.
export interface TagRow {
  id: number;
  key: string;
  values: string[];
}

let rowSeq = 0;
export const newTagRow = (key = "", values: string[] = []): TagRow => ({ id: ++rowSeq, key, values });

/** Incoming values of a stored custom tag split on `|`, `,` or `;` (legacy `addCustomTag`). */
const VALUE_SPLIT = /[|,;]/;

export const tokensOf = (v: string | string[] | null | undefined): string[] =>
  (Array.isArray(v) ? v : String(v ?? "").split(VALUE_SPLIT)).map((s) => s.trim()).filter(Boolean);

/** Rows from a track's `custom_fields` map. */
export const rowsFromFields = (fields: Record<string, string | string[]> | undefined): TagRow[] =>
  Object.entries(fields ?? {}).map(([k, v]) => newTagRow(k, tokensOf(v)));

/** `[{key, value}]` for the API: rows with an empty key or no values are dropped; values join on the separator. */
export function rowsToTags(rows: readonly TagRow[], delimiter: string): { key: string; value: string }[] {
  const delim = delimiter || "|";
  return rows.filter((t) => t.key.trim() && t.values.length).map((t) => ({ key: t.key.trim(), value: t.values.join(delim) }));
}
