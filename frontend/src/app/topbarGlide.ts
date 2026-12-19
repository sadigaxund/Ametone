import { publishTopbarFit } from "./topbarFit";

/** How much the bar shows, widest first: every label; only the active label; that without the wordmark; icons only. */
const FITS = ["full", "active", "tight", "icons"] as const;

/** Try each fit, widest first, and keep the first under which nothing overflows (each try is one layout read). */
function fitBar(el: HTMLElement) {
  const nav = el.querySelector("nav");
  for (const f of FITS) {
    el.setAttribute("data-fit", f);
    if (el.scrollWidth <= el.clientWidth + 1 && (!nav || nav.scrollWidth <= nav.clientWidth + 1)) return publishTopbarFit(f);
  }
  publishTopbarFit("icons");
}

/** Lays the bar out: picks the fit, gives each tab its width in pixels. With `animate` the widths glide (app.css,
 *  `[data-topbar]`) and the library's underline with them, else they land at once. */
export function layoutBar(el: HTMLElement, animate: boolean) {
  const tabs = [...el.querySelectorAll<HTMLElement>("[data-nav-list-item]")];
  const from = tabs.map((t) => t.getBoundingClientRect().width);
  el.setAttribute("data-measure", "");
  for (const t of tabs) t.style.width = "";
  fitBar(el);
  const to = tabs.map((t) => t.getBoundingClientRect().width);
  if (animate) {
    tabs.forEach((t, i) => (t.style.width = `${from[i]}px`));
    void el.offsetWidth; // commit the old widths, so the change below is a transition
  }
  el.removeAttribute("data-measure");
  tabs.forEach((t, i) => (t.style.width = `${to[i]}px`));
}
