import { create } from "zustand";
import type { Quality } from "./names";

/** What the user chose to keep on this device. `key` is the track_id (stable), playlist id, or the album/artist name. */
export interface KeptItem {
  kind: "track" | "playlist" | "album" | "artist" | "favorites";
  key: string;
  name: string;
  /** Overrides the device's Offline Quality for this item. */
  quality?: Quality;
}

export interface OfflinePrefs {
  budgetGb: number;
  offlineQuality: Quality;
  streamingQuality: "original" | "compact-on-data" | "compact";
  autoCopies: boolean;
  downloadOn: "wifi" | "any";
  kept: KeptItem[];
}

const KEY = "youtify.offline.v1";
export const DEFAULT_PREFS: OfflinePrefs = {
  budgetGb: 10,
  offlineQuality: "original",
  streamingQuality: "compact-on-data",
  autoCopies: true,
  downloadOn: "wifi",
  kept: [],
};

function read(): OfflinePrefs {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<OfflinePrefs>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

interface Store extends OfflinePrefs {
  set: (patch: Partial<OfflinePrefs>) => void;
}

/** Offline settings for this browser only (Settings > Storage & Offline). */
export const useOfflinePrefs = create<Store>((set, get) => ({
  ...read(),
  set: (patch) => {
    set(patch);
    const { budgetGb, offlineQuality, streamingQuality, autoCopies, downloadOn, kept } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ budgetGb, offlineQuality, streamingQuality, autoCopies, downloadOn, kept }));
    } catch {
      /* private window: the choice lasts for this visit */
    }
  },
}));

export const sameKept = (a: Pick<KeptItem, "kind" | "key">, b: Pick<KeptItem, "kind" | "key">) => a.kind === b.kind && a.key === b.key;
