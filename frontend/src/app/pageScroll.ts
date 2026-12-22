import { keysOn } from "./keys/mode";

/** What scrolls the open page: `#app-main` on a phone (app.css), the document on a computer. */
export function pageScroller(): HTMLElement {
  const main = document.getElementById("app-main");
  return main && getComputedStyle(main).overflowY === "auto" ? main : document.documentElement;
}

/** Back to the open page's top, at once with reduced motion. */
export function pageToTop() {
  const behavior = keysOn() || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  pageScroller().scrollTo({ top: 0, behavior });
}
