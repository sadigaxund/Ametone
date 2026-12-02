import { useSyncExternalStore } from "react";

/** Live `matchMedia` result (false during SSR/tests without matchMedia). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The root font size in px: Interface Size (and theme.css on very wide screens) change it. */
export function remPx(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

/** Fired after Interface Size changes the root font size (app/uiScale.ts). */
export const UI_SCALE_EVENT = "ametone:uiscale";

/**
 * Whether the window is at least `rem` wide, in the UI's own rem. Media queries measure rem at the browser's base size,
 * so a 125% Interface Size would keep a three-column layout down to the same width with every column a quarter wider.
 */
export function useMinWidthRem(rem: number): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("resize", cb);
      window.addEventListener(UI_SCALE_EVENT, cb);
      return () => {
        window.removeEventListener("resize", cb);
        window.removeEventListener(UI_SCALE_EVENT, cb);
      };
    },
    () => window.innerWidth >= rem * remPx(),
    () => true,
  );
}

/** Phone layout: under 56.3rem (900 px at 100%). Scales with Interface Size. */
export const MOBILE_MAX_REM = 56.3125;
export const useIsMobile = () => !useMinWidthRem(MOBILE_MAX_REM);
