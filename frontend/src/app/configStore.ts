import { create } from "zustand";
import { getConfig, type AppConfig } from "@/api";

interface ConfigState {
  config: AppConfig | null;
  /** idle -> loading -> ready | failed (failed behaves as browser-download mode). */
  status: "idle" | "loading" | "ready" | "failed";
  load: () => Promise<void>;
}

export const useConfig = create<ConfigState>((set, get) => ({
  config: null,
  status: "idle",
  load: async () => {
    if (get().status === "loading") return;
    set({ status: "loading" });
    try {
      set({ config: await getConfig(), status: "ready" });
    } catch {
      set({ config: null, status: "failed" });
    }
  },
}));

/** True when the backend saves to a directory (Library/Settings available). */
export const useServerSaveMode = () =>
  useConfig((s) => s.config !== null && !s.config.browser_download_mode);
