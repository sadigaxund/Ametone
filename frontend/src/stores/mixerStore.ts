import { create } from "zustand";

/** Effect set sent to /stream (never range or silence: those are export-only). */
export interface FxParams {
  eq_preset: string;
  mbc_preset: string;
  enhance_mode: string;
  enhance_intensity: string;
  normalize: boolean;
  normalize_i: string;
  original: boolean;
  /** Preview quality is part of a mix's identity (R10). */
  quality: "hq" | "fast";
}

export interface Snapshot {
  id: number;
  params: FxParams;
  label: string;
}

export const MAX_SNAPSHOTS = 200;

interface MixerState {
  snapshots: Snapshot[];
  activeId: number | null;
  seq: number;
  /** Adds the combo when new (prepended, capped) and marks it active. */
  record: (key: string, params: FxParams, label: string) => void;
  remove: (id: number) => void;
  setActive: (id: number | null) => void;
  clear: () => void;
}

export const useMixer = create<MixerState>((set) => ({
  snapshots: [],
  activeId: null,
  seq: 0,
  record: (key, params, label) =>
    set((s) => {
      const hit = s.snapshots.find((x) => snapshotKey(x.params) === key);
      if (hit) return { activeId: hit.id };
      const id = s.seq + 1;
      const next = [{ id, params: { ...params }, label }, ...s.snapshots].slice(0, MAX_SNAPSHOTS);
      return { snapshots: next, activeId: id, seq: id };
    }),
  remove: (id) =>
    set((s) => ({ snapshots: s.snapshots.filter((x) => x.id !== id), activeId: s.activeId === id ? null : s.activeId })),
  setActive: (id) => set({ activeId: id }),
  clear: () => set({ snapshots: [], activeId: null }),
}));

/** Dedupe key: `eq|mbc|enhance|intensity|normalize|normalize_i|original|quality` (mixer.js paramsKey + quality). */
export function snapshotKey(p: FxParams): string {
  return [p.eq_preset || "", p.mbc_preset || "", p.enhance_mode || "", p.enhance_intensity, !!p.normalize, p.normalize_i, !!p.original, p.quality === "fast" ? "fast" : "hq"].join("|");
}
