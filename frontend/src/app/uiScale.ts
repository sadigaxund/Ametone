// Interface size (Settings > This device): one base text size for the whole UI, saved per browser.
// "auto" keeps the stylesheet's own sizes (theme.css enlarges text on very wide screens).
import { useSyncExternalStore } from "react";
import { UI_SCALE_EVENT } from "@/util/useMediaQuery";
import { APP_BUILD } from "./appBuild";

/** A phone: the Android app, or a touch screen whose window is phone-sized either way round. Interface Size is
 *  hidden there and Auto applies (owner, 2026-12-06); desktops and tablets keep it. */
export const PHONE_UI_QUERY = "(hover: none) and (max-width: 599px), (hover: none) and (max-height: 599px)";
export const isPhoneUi = () => APP_BUILD || (typeof matchMedia !== "undefined" && matchMedia(PHONE_UI_QUERY).matches);

export const UI_SCALES = ["auto", "100", "125", "150", "200"] as const;
export type UiScale = (typeof UI_SCALES)[number];

const KEY = "ametone.uiScale";
const listeners = new Set<() => void>();

function read(): UiScale {
  if (isPhoneUi()) return "auto";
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
