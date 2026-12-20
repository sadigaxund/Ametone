// The stretch at a page's end in the Android app (PHN-38). Android's own pulls the whole picture, the background and the
// top bar too; here only the page's content gives way and springs back.
import { APP_BUILD } from "./appBuild";
import { pageScroller } from "./pageScroll";

/** The most the content stretches, and how far the finger goes to get near it. */
const MOST = 0.085;
const REACH = 400;
/** How quickly the content follows the finger and goes back (per second), without passing its place. */
const FOLLOW = 26;
const BACK = 15;

type Edge = "top" | "bottom";

/** A sheet, a slider, a dragged row or a list with its own scroll: not the page's. */
function itsOwn(from: Element, main: HTMLElement): boolean {
  for (let e: Element | null = from; e && e !== main; e = e.parentElement) {
    const c = getComputedStyle(e);
    if (c.position === "fixed" || c.touchAction === "none" || (/auto|scroll/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 1)) return true;
  }
  return !main.contains(from);
}

/** Starts it; returns the stop. Elsewhere than in the app only with `localStorage["ametone.stretch"]="on"` (checks). */
export function startStretch(): () => void {
  if (!(APP_BUILD || localStorage.getItem("ametone.stretch") === "on") || !matchMedia("(pointer: coarse)").matches) return () => undefined;
  document.documentElement.dataset.stretch = ""; // app.css: Android's own off
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let main: HTMLElement | null = null, x0 = 0, y0 = 0, from = 0, edge: Edge | null = null, frame = 0;
  let last = 0, lastAt = 0, speed = 0, held = false, grip = false; // grip: this touch pulls at an end
  // A critically damped spring: touch reports come seldom while a page scrolls, the picture moves on every frame.
  let amount = 0, pace = 0, goal = 0, pull = FOLLOW, drawnAt = 0;

  const clear = () => { for (const p of ["transform", "transform-origin", "will-change"]) main?.style.removeProperty(p); };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = amount = pace = goal = 0;
    edge = null;
    clear();
  };
  const draw = (now: number) => {
    frame = 0;
    if (!main || !edge) return;
    const dt = Math.max(0.001, (now - drawnAt) / 1000), off = amount - goal, c = pace + pull * off, e = Math.exp(-pull * dt);
    drawnAt = now;
    amount = goal + (off + c * dt) * e;
    pace = (pace - pull * c * dt) * e;
    if (pull === BACK && pace <= 0 && amount < 0.0005) return stop();
    main.style.transform = `scaleY(${1 + amount})`;
    frame = requestAnimationFrame(draw);
  };
  const run = () => {
    if (frame) return;
    drawnAt = performance.now();
    frame = requestAnimationFrame(draw);
  };
  const start = (e: Edge, y: number) => {
    if (edge && edge !== e) stop();
    edge = e;
    from = y;
    pull = FOLLOW;
    // The end stands still and what is above it (below it, at the top) moves away.
    if (!amount) {
      const top = main!.getBoundingClientRect().top;
      main!.style.transformOrigin = `50% ${e === "bottom" ? innerHeight - top : -Math.min(0, top)}px`;
      main!.style.willChange = "transform";
    }
    run();
  };
  const release = () => {
    goal = 0;
    pull = BACK;
  };
  const ends = (): { top: boolean; bottom: boolean } => {
    const s = pageScroller(), room = s.scrollHeight - s.clientHeight;
    return room > 1 ? { top: s.scrollTop <= 0, bottom: s.scrollTop >= room - 1 } : { top: false, bottom: false };
  };

  const down = (e: TouchEvent) => {
    grip = false;
    const t = e.touches[0]!, el = document.getElementById("app-main");
    held = !!el && e.touches.length === 1 && !calm.matches && !itsOwn(e.target as Element, el);
    main = el;
    x0 = t.clientX;
    y0 = t.clientY;
  };
  const move = (e: TouchEvent) => {
    if (!held || !main) return;
    if (e.touches.length > 1) { held = false; return release(); }
    const t = e.touches[0]!, dy = t.clientY - y0;
    if (!grip) {
      if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(t.clientX - x0)) return;
      const at = ends();
      if (at.bottom && dy < 0) start("bottom", t.clientY);
      else if (at.top && dy > 0) start("top", t.clientY);
      else { y0 = t.clientY; return; } // still scrolling: the pull counts from where the end was reached
      grip = true;
      return;
    }
    const far = edge === "bottom" ? from - t.clientY : t.clientY - from;
    if (far < 0) { y0 = t.clientY; grip = false; return release(); }
    goal = MOST * (1 - Math.exp(-far / REACH));
  };
  const up = () => {
    held = false;
    release();
  };
  // A scroll that arrives at the end on its own: a short give, as hard as it was fast.
  const scrolled = () => {
    const s = pageScroller(), now = performance.now(), y = s.scrollTop;
    if (now - lastAt < 100) speed = (y - last) / Math.max(1, now - lastAt);
    else speed = 0;
    last = y;
    lastAt = now;
    const at = ends();
    if (held || edge || calm.matches || Math.abs(speed) < 0.8 || !(speed > 0 ? at.bottom : at.top)) return;
    main = document.getElementById("app-main");
    if (!main) return;
    start(speed > 0 ? "bottom" : "top", 0);
    pace = Math.min(1.4, Math.abs(speed) * 0.35); // a push, which the spring takes back
    release();
  };

  const quiet = { passive: true, capture: true } as const;
  addEventListener("touchstart", down, quiet);
  addEventListener("touchmove", move, quiet);
  addEventListener("touchend", up, quiet);
  addEventListener("touchcancel", up, quiet);
  addEventListener("scroll", scrolled, quiet);
  return () => {
    stop();
    delete document.documentElement.dataset.stretch;
    removeEventListener("touchstart", down, quiet);
    removeEventListener("touchmove", move, quiet);
    removeEventListener("touchend", up, quiet);
    removeEventListener("touchcancel", up, quiet);
    removeEventListener("scroll", scrolled, quiet);
  };
}
