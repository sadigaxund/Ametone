// Selecting several tracks (owner, 2026-12-08, mock S1 https://claude.ai/artifact/K3zMtUGhxJXGb8fiQBxG1Y): one list at a
// time. A long-press (phone), Ctrl-click, Shift-click or a row menu's Select (computer) starts it; while it is
// on, a tap on a row toggles it; the top bar turns into the selection bar. Leaving the screen or × ends it.
import { create } from "zustand";
import type { PlaylistSummary } from "@/api";

/**
 * What the selected rows are, which sets the bar's actions. Library lists and Unresolved hold tracks; the Trash its
 * entries (id = track_id); Up Next its queue entries (id = "q<qid>", a track can be queued twice); a Shared list tracks;
 * Import's This Phone search the files found (id = uri).
 */
export type SelectionKind = "tracks" | "unresolved" | "shared" | "trash" | "queue" | "phone";

/** Anything a list shows as a row: its id is unique in that list. */
export interface Pickable { id: number | string }

export interface SelectionContext {
  kind: SelectionKind;
  /** The list as shown, for ranges and Select All. */
  list: Pickable[];
  /** Inside a manual playlist: Remove from Playlist. */
  inPlaylistId: string | null;
  manualPlaylists: PlaylistSummary[];
  /** Inside a Shared list: Remove from This Shared List. */
  shareToken?: string;
  /** Called after an action changed what the list holds (This Phone search looks again). */
  after?: () => void;
}

interface Selection {
  items: Pickable[];
  /** Index in `ctx.list` of the last row picked alone (Shift-click ranges start there). */
  anchor: number | null;
  ctx: SelectionContext | null;
}

export const useSelection = create<Selection>(() => ({ items: [], anchor: null, ctx: null }));

export const isSelecting = () => useSelection.getState().items.length > 0;
/**
 * Whether rows of this kind are being selected. Up Next sits beside the page's lists (the player), so a selection
 * there does not turn the page's rows into ticks, nor the other way round. Without a kind: any selection.
 */
export const useSelecting = (kind?: SelectionKind) =>
  useSelection((s) => s.items.length > 0 && (kind === undefined || (s.ctx?.kind === "queue") === (kind === "queue")));
export const useIsSelected = (id: number | string, kind?: SelectionKind) =>
  useSelection((s) => (kind === undefined || s.ctx?.kind === kind) && s.items.some((t) => t.id === id));

/** The same list again, though a refetch made a new array: there is one Trash and one Up Next; Shared lists by token. */
const sameList = (a: SelectionContext | null, b: SelectionContext) =>
  !!a && a.kind === b.kind && (a.kind === "trash" || a.kind === "queue" || a.kind === "phone" || (a.kind === "shared" ? a.shareToken === b.shareToken : a.list === b.list));

export function clearSelection() {
  if (!useSelection.getState().items.length && !useSelection.getState().ctx) return;
  useSelection.setState({ items: [], anchor: null, ctx: null });
  // Esc counts as a keyboard event, so the focused row would draw its focus ring; Tab starts from the page again.
  if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
}

/** Pick or unpick one row (it becomes the anchor). Starting in another list starts over. */
export function toggleSelected(item: Pickable, index: number, ctx: SelectionContext) {
  const s = useSelection.getState();
  const same = sameList(s.ctx, ctx);
  const items = same ? s.items : [];
  const on = items.some((t) => t.id === item.id);
  useSelection.setState({ items: on ? items.filter((t) => t.id !== item.id) : [...items, item], anchor: index, ctx });
}

/** Shift-click: every row from the anchor to this one is picked. */
export function selectRange(index: number, ctx: SelectionContext) {
  const s = useSelection.getState();
  const same = sameList(s.ctx, ctx);
  const from = same && s.anchor != null ? s.anchor : index;
  const [a, b] = from <= index ? [from, index] : [index, from];
  const items = same ? [...s.items] : [];
  for (const it of ctx.list.slice(a, b + 1)) if (!items.some((t) => t.id === it.id)) items.push(it);
  useSelection.setState({ items, anchor: from, ctx });
}

export function selectAll() {
  const ctx = useSelection.getState().ctx;
  if (ctx) useSelection.setState({ items: [...ctx.list] });
}

// Leaving the screen ends the selection (its bar's actions belong to that list).
if (typeof window !== "undefined") window.addEventListener("hashchange", clearSelection);
