import { publishTopbarFit } from "./topbarFit";

/** How the bar is laid out, widest first: names beside the icons; names under them; that without the wordmark; icons only. */
const FITS = ["full", "under", "bare", "icons"] as const;

/** Try each fit, widest first, and keep the first under which nothing overflows (each try is one layout read). */
function fitBar(el: HTMLElement) {
  const box = el.querySelector("nav ul") ?? el; // the tabs alone: the underline moves later and may still stick out
  for (const f of FITS) {
    el.setAttribute("data-fit", f);
    if (box.scrollWidth <= box.clientWidth + 1) return publishTopbarFit(f);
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
