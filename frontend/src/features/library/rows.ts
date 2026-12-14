// Library rows changed in place (VIS-25): the cached /library list is updated from what the page did and what the
// server answered, never downloaded again for a change to a few tracks.
import type { LibraryItem, LibraryItemDetail } from "@/api";
import { queryClient } from "@/app/queryClient";
import { libraryKey } from "./data";

type Lib = { items: LibraryItem[] };

/** Change these rows now; returns how to put each one back as it was (a refusal). */
export function changeRows(ids: Iterable<number>, fn: (t: LibraryItem) => LibraryItem): (id: number) => void {
  const these = new Set(ids);
  const before = new Map<number, LibraryItem>();
  queryClient.setQueryData<Lib>(libraryKey, (d) => d && {
    ...d,
    items: d.items.map((t) => {
      if (!these.has(t.id)) return t;
      before.set(t.id, t);
      return fn(t);
    }),
  });
  return (id) => {
    const old = before.get(id);
    if (old) queryClient.setQueryData<Lib>(libraryKey, (d) => d && { ...d, items: d.items.map((t) => (t.id === id ? old : t)) });
  };
}

/**
 * The server's answer for one track (a PATCH, a detail) into its row. The row keeps what only /library adds
 * (listening, the picture's address) unless the answer has it; `newPicture` drops the picture's address, which then
 * comes from the track's own cover until the next list.
 */
export function mergeRow(detail: LibraryItemDetail, newPicture = false) {
  const { effects: _e, delimiter: _d, ...fields } = detail;
  void _e; void _d;
  queryClient.setQueryData<Lib>(libraryKey, (d) => d && {
    ...d,
    items: d.items.map((t) => {
      if (t.id !== detail.id) return t;
      const next: LibraryItem = { ...t, ...fields };
      if (newPicture) delete next.cover_hash;
      return next;
    }),
  });
}
