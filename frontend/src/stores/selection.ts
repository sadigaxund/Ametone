// Selecting several tracks (owner, 2026-12-08, mock S1 https://claude.ai/artifact/K3zMtUGhxJXGb8fiQBxG1Y): one list at a
// time. A long-press (phone), the cover's hover checkbox, Ctrl-click or Shift-click (computer) starts it; while it is
// on, a tap on a row toggles it; the top bar turns into the selection bar. Leaving the screen or × ends it.
import { create } from "zustand";
import type { LibraryItem, PlaylistSummary } from "@/api";

/** What the selected rows are, which sets the bar's actions. */
export type SelectionKind = "tracks" | "unresolved";

export interface SelectionContext {
  kind: SelectionKind;
  /** The list as shown, for ranges and Select All. */
  list: LibraryItem[];
  /** Inside a manual playlist: Remove from Playlist. */
  inPlaylistId: string | null;
  manualPlaylists: PlaylistSummary[];
}

interface Selection {
  items: LibraryItem[];
  /** Index in `ctx.list` of the last row picked alone (Shift-click ranges start there). */
  anchor: number | null;
  ctx: SelectionContext | null;
}

export const useSelection = create<Selection>(() => ({ items: [], anchor: null, ctx: null }));

export const isSelecting = () => useSelection.getState().items.length > 0;
export const useSelecting = () => useSelection((s) => s.items.length > 0);
export const useIsSelected = (id: number) => useSelection((s) => s.items.some((t) => t.id === id));

export function clearSelection() {
  if (useSelection.getState().items.length || useSelection.getState().ctx) useSelection.setState({ items: [], anchor: null, ctx: null });
}

/** Pick or unpick one row (it becomes the anchor). Starting in another list starts over. */
export function toggleSelected(item: LibraryItem, index: number, ctx: SelectionContext) {
  const s = useSelection.getState();
  const same = s.ctx?.list === ctx.list;
  const items = same ? s.items : [];
  const on = items.some((t) => t.id === item.id);
  useSelection.setState({ items: on ? items.filter((t) => t.id !== item.id) : [...items, item], anchor: index, ctx });
}

/** Shift-click: every row from the anchor to this one is picked. */
export function selectRange(index: number, ctx: SelectionContext) {
  const s = useSelection.getState();
  const from = s.ctx?.list === ctx.list && s.anchor != null ? s.anchor : index;
  const [a, b] = from <= index ? [from, index] : [index, from];
  const items = s.ctx?.list === ctx.list ? [...s.items] : [];
  for (const it of ctx.list.slice(a, b + 1)) if (!items.some((t) => t.id === it.id)) items.push(it);
  useSelection.setState({ items, anchor: s.ctx?.list === ctx.list && s.anchor != null ? s.anchor : index, ctx });
}

export function selectAll() {
  const ctx = useSelection.getState().ctx;
  if (ctx) useSelection.setState({ items: [...ctx.list] });
}

// Leaving the screen ends the selection (its bar's actions belong to that list).
if (typeof window !== "undefined") window.addEventListener("hashchange", clearSelection);
