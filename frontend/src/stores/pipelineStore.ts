import { create } from "zustand";

export type StepState = "idle" | "active" | "done";

export interface PipelineState {
  visible: boolean;
  cache: StepState;
  process: StepState;
  connectorDone: boolean;
  /** 0-100; 0-50 = cache phase, 50-100 = process phase. */
  pct: number;
  label: string;
  /** Save in flight: the button counts it. */
  saving: boolean;
  /** 0-100 of the work that was left when Save was pressed; `saveFrom` is where `pct` stood then. */
  savePct: number;
  saveFrom: number;
  /** "Saved successfully!" block. */
  success: boolean;
  /** The last save failed ("Failed" in the bar, plus an error toast). */
  failed: boolean;
}

const initial: PipelineState = {
  visible: false, cache: "idle", process: "idle", connectorDone: false, pct: 0, label: "Preparing…", saving: false, savePct: 0, saveFrom: 0, success: false, failed: false,
};

interface PipelineActions {
  patch: (p: Partial<PipelineState>) => void;
  /** `setPipelineProgress`: clamps to 0-100. */
  progress: (pct: number, label?: string) => void;
  /** `showPipeline`: fresh bar with both steps idle. */
  show: () => void;
  hide: () => void;
  reset: () => void;
}

export const usePipeline = create<PipelineState & PipelineActions>((set) => ({
  ...initial,
  patch: (p) => set(p),
  progress: (to, label) => set((s) => {
    const pct = Math.max(0, Math.min(100, to));
    const done = ((pct - s.saveFrom) / (100 - s.saveFrom)) * 100;
    return { pct, label: label ?? s.label, savePct: s.saving ? Math.max(s.savePct, done) : s.savePct }; // it never counts back
  }),
  show: () => set({ visible: true, pct: 0, label: "Preparing…", cache: "idle", process: "idle", connectorDone: false, failed: false }),
  hide: () => set({ visible: false }),
  reset: () => set(initial),
}));
