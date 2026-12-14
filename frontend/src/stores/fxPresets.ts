import { create } from "zustand";
import { ApiError, getFxPresets, putFxPresets, type FxPresetsDoc } from "@/api";
import { toastError } from "@/app/toast";

const EMPTY: FxPresetsDoc = { eq: [], looks: [], looks_order: [], looks_hidden: [] };

interface State {
  doc: FxPresetsDoc;
  loaded: boolean;
  /** Fetch once (later calls do nothing). */
  load: () => void;
  /** Apply a change now and store it. On failure the previous document comes back and the reason is returned (and
   * shown as a toast unless `quiet`, for callers that show it themselves). */
  update: (fn: (d: FxPresetsDoc) => FxPresetsDoc, opts?: { quiet?: boolean }) => Promise<string | undefined>;
}

let loading = false;

/** A 404 means the server predates /fx-presets (the page was updated, the server not restarted). */
function reason(e: unknown): string {
  console.warn("Presets not saved", e);
  if (e instanceof ApiError && e.status === 404) return "the server is older than this page, restart it";
  return "the server did not take it";
}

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
  update: async (fn, opts) => {
    const before = get().doc;
    const next = fn(before);
    set({ doc: next });
    try {
      set({ doc: await putFxPresets(next) });
      return undefined;
    } catch (e) {
      set({ doc: before });
      const why = reason(e);
      if (!opts?.quiet) toastError("Your presets were not saved");
      return why;
    }
  },
}));
