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

/**
 * Lays the bar out: picks the fit, then gives every tab its measured width in pixels and puts the underline under
 * the current tab (docs/next-round-design.md, "Glide"). Widths are numbers, not `auto`, so the browser can animate
 * them: with `animate`, each tab goes from the width it has now to its new one and the underline glides along, all
 * on one curve (app.css, `[data-topbar]`). Without it (first paint, resize, fonts) everything lands at once.
 */
export function layoutBar(el: HTMLElement, animate: boolean) {
  const tabs = [...el.querySelectorAll<HTMLElement>("[data-nav-list-item]")];
  const glide = el.querySelector<HTMLElement>("[data-glide]");
  const from = tabs.map((t) => t.getBoundingClientRect().width);
  el.setAttribute("data-measure", "");
  for (const t of tabs) t.style.width = "";
  fitBar(el);
  const to = tabs.map((t) => t.getBoundingClientRect().width);
  const box = el.getBoundingClientRect();
  const cur = tabs.find((t) => t.hasAttribute("data-current"))?.getBoundingClientRect();
  if (animate) {
    tabs.forEach((t, i) => (t.style.width = `${from[i]}px`));
    void el.offsetWidth; // commit the old widths, so the change below is a transition
  }
  el.removeAttribute("data-measure");
  tabs.forEach((t, i) => (t.style.width = `${to[i]}px`));
  if (!glide) return;
  if (!cur) {
    glide.style.opacity = "0";
    return;
  }
  const inset = 8; // the library's own underline sits inset-x-2 in the tab
  if (!animate) glide.setAttribute("data-still", "");
  glide.style.opacity = "1";
  glide.style.top = `${cur.bottom - box.top - 2}px`;
  glide.style.width = `${Math.max(0, cur.width - 2 * inset)}px`;
  glide.style.transform = `translateX(${cur.left - box.left + inset}px)`;
  if (!animate) {
    void glide.offsetWidth;
    glide.removeAttribute("data-still");
  }
}
