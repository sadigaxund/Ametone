// The library list fetched as changes (docs/plan.md 36): `GET /library?since=<rev>` answers the rows changed since
// then and the ids that went (`removed`); the server's changes.py. An answer without `removed` is the whole list
// (an older server, an unknown rev, a server restarted since).

export interface LibraryList<T> {
  items: T[];
  /** Names this list; sent back as `since`. Absent from an older server. */
  rev?: string;
}

export interface LibraryChanges<T> extends LibraryList<T> {
  removed?: number[];
}

/** The list with a changes answer applied: changed rows in place, new ones first, gone ones out. */
export function applyChanges<T extends { id: number }>(full: LibraryList<T> | undefined, part: LibraryChanges<T>): LibraryList<T> {
  if (!part.removed || !full) return { items: part.items, rev: part.rev };
  const byId = new Map(part.items.map((t) => [t.id, t]));
  const gone = new Set(part.removed);
  const kept = full.items.filter((t) => !gone.has(t.id)).map((t) => byId.get(t.id) ?? t);
  const had = new Set(full.items.map((t) => t.id));
  return { items: [...part.items.filter((t) => !had.has(t.id)), ...kept], rev: part.rev };
}
