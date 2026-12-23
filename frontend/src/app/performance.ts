// Performance Mode (Settings › Display, SET-51): for slow devices, on this device. No background, rain, glass, blur or
// motion; what was chosen for them stays saved. Only the user switches it (`--performance`: on for one start).
import { create } from "zustand";
import { desktop } from "./desktop";

const KEY = "ametone.performance";

function read(): boolean {
  if (desktop?.performance) return true;
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export const usePerformance = create<{ on: boolean }>(() => ({ on: read() }));
export const performanceOn = () => usePerformance.getState().on;

const mark = () => document.documentElement.toggleAttribute("data-performance", performanceOn());
mark();

export function setPerformance(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* this visit only */
  }
  usePerformance.setState({ on });
  mark();
}

const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
/** Nothing glides or moves by itself: Performance Mode, or the system asks for less motion. */
export const calm = () => performanceOn() || reduce.matches;
