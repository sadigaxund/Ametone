import { create } from "zustand";
import { getFxPresets, putFxPresets, type FxPresetsDoc } from "@/api";
import { toastError } from "@/app/toast";

const EMPTY: FxPresetsDoc = { eq: [], looks: [], looks_order: [], looks_hidden: [] };

interface State {
  doc: FxPresetsDoc;
  loaded: boolean;
  /** Fetch once (later calls do nothing). */
  load: () => void;
  /** Apply a change now and store it; on failure the previous document comes back and the error is shown. */
  update: (fn: (d: FxPresetsDoc) => FxPresetsDoc) => Promise<boolean>;
}

let loading = false;

/** The user's EQ profiles and Looks (server-side, shared by every device using this library). */
export const useFxPresets = create<State>((set, get) => ({
  doc: EMPTY,
  loaded: false,
  load: () => {
    if (loading || get().loaded) return;
    loading = true;
    getFxPresets()
      .then((doc) => set({ doc, loaded: true }))
      .catch(() => set({ loaded: true })) // no presets is a working state; saving will report a real problem
      .finally(() => { loading = false; });
  },
  update: async (fn) => {
    const before = get().doc;
    const next = fn(before);
    set({ doc: next });
    try {
      set({ doc: await putFxPresets(next) });
      return true;
    } catch (e) {
      set({ doc: before });
      toastError(`Could not save: ${e instanceof Error ? e.message : "unknown error"}`);
      return false;
    }
  },
}));
