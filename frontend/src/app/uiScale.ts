// Interface size (Settings > This device): one base text size for the whole UI, saved per browser.
// "auto" keeps the stylesheet's own sizes (theme.css enlarges text on very wide screens).
import { useSyncExternalStore } from "react";
import { UI_SCALE_EVENT } from "@/util/useMediaQuery";

export const UI_SCALES = ["auto", "100", "125", "150", "200"] as const;
export type UiScale = (typeof UI_SCALES)[number];

const KEY = "youtify.uiScale";
const listeners = new Set<() => void>();

function read(): UiScale {
  try {
    const v = localStorage.getItem(KEY);
    return (UI_SCALES as readonly string[]).includes(v ?? "") ? (v as UiScale) : "auto";
  } catch {
    return "auto";
  }
}

/** Sets the root font size; every rem in the UI follows it. */
export function applyUiScale(scale: UiScale = read()) {
  document.documentElement.style.fontSize = scale === "auto" ? "" : `${scale}%`;
  window.dispatchEvent(new Event(UI_SCALE_EVENT)); // layout switches measured in rem re-check
}

export function setUiScale(scale: UiScale) {
  try {
    if (scale === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, scale);
  } catch {
    /* storage blocked: applies until reload */
  }
  applyUiScale(scale);
  listeners.forEach((l) => l());
}

export function useUiScale(): UiScale {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => "auto",
  );
}
