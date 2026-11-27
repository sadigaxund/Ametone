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
  /** Save in flight: the Download button is disabled. */
  saving: boolean;
  /** "Saved successfully!" block. */
  success: boolean;
  /** The last save failed ("Failed" in the bar, plus an error toast). */
  failed: boolean;
}

const initial: PipelineState = {
  visible: false, cache: "idle", process: "idle", connectorDone: false, pct: 0, label: "Preparing…", saving: false, success: false, failed: false,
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
  progress: (pct, label) => set((s) => ({ pct: Math.max(0, Math.min(100, pct)), label: label ?? s.label })),
  show: () => set({ visible: true, pct: 0, label: "Preparing…", cache: "idle", process: "idle", connectorDone: false, failed: false }),
  hide: () => set({ visible: false }),
  reset: () => set(initial),
}));
