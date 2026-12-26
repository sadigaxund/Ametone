// The faded edge of a sideways scroller is as wide as what is hidden past it, up to the full width (VIS-46).
// Upstream: sadigaxund/my-you-eye#231
const SCROLLER = ".edge-fade-x";

function size(el: HTMLElement) {
  const css = getComputedStyle(el), px = (v: string) => parseFloat(v) || 0;
  // The room kept for a scrollbar at the side is empty, so it hides nothing.
  const gutter = Math.max(0, el.offsetWidth - el.clientWidth - px(css.borderLeftWidth) - px(css.borderRightWidth));
  const before = Math.abs(el.scrollLeft), after = el.scrollWidth - el.clientWidth - before;
  for (const [name, hidden] of [["--_fade-s", before], ["--_fade-e", after]] as const)
    el.style.setProperty(name, `min(${Math.max(0, Math.round(hidden - gutter))}px, var(--fade-edge))`);
}

/** Starts it for every scroller on the page, now and later; returns the stop. */
export function startFadeEdges(): () => void {
  const scrolled = (e: Event) => { if (e.target instanceof HTMLElement && e.target.matches(SCROLLER)) size(e.target); };
  const all = () => document.querySelectorAll<HTMLElement>(SCROLLER).forEach(size);
  // The library marks an edge as faded when content or room changes: its width is set with it.
  const marks = new MutationObserver((list) => new Set(list.map((m) => m.target as HTMLElement)).forEach((el) => el.matches(SCROLLER) && size(el)));
  marks.observe(document.body, { subtree: true, attributeFilter: ["data-fade-start", "data-fade-end"] });
  document.addEventListener("scroll", scrolled, { capture: true, passive: true });
  window.addEventListener("resize", all);
  all();
  return () => {
    marks.disconnect();
    document.removeEventListener("scroll", scrolled, true);
    window.removeEventListener("resize", all);
  };
}
