// The device this one controls (PLY-59): who it is, kept over a restart. What happens with it: controlling.ts.
import { create } from "zustand";
import type { ApartDevice, LibraryItem } from "@/api";

const KEY = "ametone.controlling";
interface Target { id: string; name: string; kind: string }

export const useControlling = create<{ device: Target | null }>(() => ({ device: null }));
export const controlling = () => useControlling.getState().device;

/** `keep`: it is looked for again, also after a restart. */
export function setControlling(device: Target | null, keep = false) {
  try {
    if (device) localStorage.setItem(KEY, device.id);
    else if (!keep) localStorage.removeItem(KEY);
  } catch {
    /* this visit only */
  }
  useControlling.setState({ device });
}

/** The device controlled when the page closed. */
export function lastControlled(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** The server has this track, so another device can play it: not one only on this phone, a link's or an opened file. */
export const onOthersToo = (t: LibraryItem) => t.id > 0 && !t.file && !t.share;

let listed: (apart: ApartDevice[]) => void = () => {};
/** The Standalone devices that are there now, with every state of the shared player. */
export const onDevices = (fn: typeof listed) => void (listed = fn);
export const deviceListed = (apart: ApartDevice[]) => listed(apart);
