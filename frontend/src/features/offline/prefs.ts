import { create } from "zustand";
import type { Quality } from "./names";

/** What the user chose to keep on this device. `key` is the track_id (stable), playlist id, the album/artist name, or
 *  for any other Browse group (genre, year, a tag value; 2026-12-05) "field\u0000value". */
export interface KeptItem {
  kind: "track" | "playlist" | "album" | "artist" | "favorites" | "group";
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
  /** The user set Automatic Copies themselves (until then it is off: a visitor's browser fills with nothing unasked). */
  autoCopiesChosen?: boolean;
  downloadOn: "wifi" | "any";
  kept: KeptItem[];
}

const KEY = "ametone.offline.v1";
export const DEFAULT_PREFS: OfflinePrefs = {
  budgetGb: 10,
  offlineQuality: "original",
  streamingQuality: "compact-on-data",
  autoCopies: false, // off until chosen (2026-12-02): opening the app must not start gigabytes of downloads
  downloadOn: "wifi",
  kept: [],
};

function read(): OfflinePrefs {
  try {
    const raw = localStorage.getItem(KEY);
    const p = raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<OfflinePrefs>) } : DEFAULT_PREFS;
    // Saved before 3.3.1 the old default (on) was written with every change; only a choice made on the switch counts.
    return p.autoCopiesChosen ? p : { ...p, autoCopies: false };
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
    const { budgetGb, offlineQuality, streamingQuality, autoCopies, autoCopiesChosen, downloadOn, kept } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ budgetGb, offlineQuality, streamingQuality, autoCopies, autoCopiesChosen, downloadOn, kept }));
    } catch {
      /* private window: the choice lasts for this visit */
    }
  },
}));

export const sameKept = (a: Pick<KeptItem, "kind" | "key">, b: Pick<KeptItem, "kind" | "key">) => a.kind === b.kind && a.key === b.key;
