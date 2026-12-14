// Play Separately (Settings › Playback, PLY-46): this device has a player of its own; this device only.
import { create } from "zustand";
import { hasFeature } from "@/api/compat";
import type { AppConfig } from "@/api/config";
import { useConfig } from "@/app/configStore";

const KEY = "ametone.separate";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export const useSeparate = create<{ on: boolean }>(() => ({ on: read() }));

export function setSeparate(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* this session only */
  }
  useSeparate.setState({ on });
}

// Another tab of this browser changed it.
window.addEventListener("storage", (e) => { if (e.key === KEY) useSeparate.setState({ on: read() }); });

/** The server knows devices with their own player; a relay needs it from the library's server too. */
const known = (c: AppConfig | null) => hasFeature(c, "play-separately") && (c?.library?.mode !== "remote" || !!c.owner_features?.includes("play-separately"));
export const useCanSeparate = () => useConfig((s) => known(s.config));
export const playsSeparately = () => useSeparate.getState().on && known(useConfig.getState().config);
