// What the top bar shows (app/Topbar.tsx measures it): every label, or less. Pages with a side index follow it, so
// they turn compact at the same width as the header.
import { useSyncExternalStore } from "react";

export type TopbarFit = "full" | "active" | "tight" | "icons";

let fit: TopbarFit = "full";
const listeners = new Set<() => void>();

export function publishTopbarFit(next: TopbarFit) {
  if (next === fit) return;
  fit = next;
  listeners.forEach((l) => l());
}

/** True while the header has dropped any label: room is short, so side indexes become a row on top. */
export const useCompactChrome = () =>
  useSyncExternalStore((cb) => (listeners.add(cb), () => listeners.delete(cb)), () => fit !== "full", () => false);
