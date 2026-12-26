// A bottom sheet let go in a quick swipe keeps the finger's speed on its way out, and what the close changes on the page
// waits until it is gone. Local fix until my-you-eye's Drawer does it (its close starts from a standstill).
import { calm } from "./performance";

const CLOSE_PX = 96, FLICK_PX = 24, FLICK_SPEED = 0.6; // as the Drawer decides (px, px, px per ms)
const RECENT_MS = 80;

let drag: { id: number; y: number; t: number; points: [number, number][] } | null = null;
let ending: (() => void) | null = null;

const offset = (sheet: HTMLElement) => parseFloat(sheet.style.getPropertyValue("--sheet-dy")) || 0;

/** The way out: from where the sheet is, at the finger's speed, slowing down a little. */
function wayOut(left: number, speed: number) {
  const ms = Math.min(280, Math.max(120, (1.5 * left) / Math.max(speed, 0.01)));
  const slope = Math.min(3.8, Math.max(1, (speed * ms) / left));
  return { duration: ms, easing: `cubic-bezier(0.25, ${(0.25 * slope).toFixed(3)}, 0.6, 1)`, fill: "forwards" as const };
}

function fling(e: PointerEvent, sheet: HTMLElement, d: NonNullable<typeof drag>) {
  const from = offset(sheet), left = sheet.offsetHeight - from;
  const [t0, y0] = d.points.find(([t]) => e.timeStamp - t <= RECENT_MS) ?? [d.t, d.y];
  const speed = Math.max(0, (e.clientY - y0) / Math.max(e.timeStamp - t0, 1)), how = wayOut(left, speed);
  const back = sheet.previousElementSibling as HTMLElement | null, target = e.target as Element;
  const both = back?.dataset.state ? [sheet, back] : [sheet];
  const run = sheet.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${sheet.offsetHeight}px)` }], how);
  const fade = both[1]?.animate([{ opacity: 1 }, { opacity: 0 }], how);
  // From now, not from the first painted frame, which a large picture (Study's) holds up.
  for (const a of [run, fade]) if (a) a.startTime = document.timeline.currentTime;
  e.stopPropagation(); // the Drawer hears it once the sheet is gone
  const eat = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
  document.addEventListener("click", eat, { capture: true, once: true });
  setTimeout(() => document.removeEventListener("click", eat, true), 120);
  ending = () => {
    ending = null;
    document.removeEventListener("click", eat, true); // the Drawer closes with a click of its own
    both.forEach((el) => { el.style.animation = "none"; });
    target.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: d.id, pointerType: e.pointerType, clientX: e.clientX, clientY: d.y + 10_000 }));
  };
  const end = ending;
  const done = () => { if (ending === end) end(); };
  run.finished.then(done, done);
}

export function flingSheets() {
  document.addEventListener("pointerdown", (e) => {
    ending?.();
    const sheet = (e.target as Element).closest<HTMLElement>("[role=dialog][data-state=open]");
    drag = sheet && e.isPrimary ? { id: e.pointerId, y: e.clientY, t: e.timeStamp, points: [] } : null;
  }, true);
  document.addEventListener("pointermove", (e) => {
    if (drag?.id !== e.pointerId) return;
    drag.points.push([e.timeStamp, e.clientY]);
    if (drag.points.length > 40) drag.points.shift();
  }, { capture: true, passive: true });
  document.addEventListener("pointerup", (e) => {
    const d = drag, sheet = (e.target as Element).closest<HTMLElement>("[role=dialog][data-state=open]");
    if (!e.isTrusted || !d || d.id !== e.pointerId) return;
    drag = null;
    const moved = e.clientY - d.y;
    if (!sheet || offset(sheet) <= 0 || calm()) return;
    if (moved > CLOSE_PX || (moved > FLICK_PX && moved / Math.max(e.timeStamp - d.t, 1) > FLICK_SPEED)) fling(e, sheet, d);
  }, true);
  document.addEventListener("pointercancel", () => { drag = null; }, true);
}
