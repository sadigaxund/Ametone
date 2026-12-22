// Where an arrow goes from here: the nearest stop that way inside the area, else the neighbouring area.
import { pageScroller } from "../pageScroll";
import { boxOf, mark } from "./mode";
import { areaOf, linesOnly, nameOf, rowOf, rowStops, stopsIn, topDialog, type Area } from "./stops";
import { hushKeyboard } from "./typing";

export type Dir = "up" | "down" | "left" | "right";

interface Seen { el: HTMLElement; name: string; index: string | null }
const seen = new Map<string, Seen>();
const keyFor = (a: Area) => (a === "main" ? `main ${location.hash}` : a);
let cameFrom: Area = "main"; // where the player bar was entered from
let anchor: number | null = null; // the column kept while moving up and down

export function remember(el: HTMLElement) {
  const a = areaOf(el);
  if (a === "dialog") return;
  if (a === "main" || a === "side") cameFrom = a;
  seen.set(keyFor(a), { el, name: nameOf(el), index: el.closest("[data-pick-index]")?.getAttribute("data-pick-index") ?? null });
}

/** Before a press: a section picked in the index, or the open tab (it scrolls to the top), is a new place on the page. */
export function leavePlace(el: HTMLElement) {
  const a = areaOf(el);
  if ((a === "side" && sectionHere()) || (a === "bar" && el.matches("[aria-current]"))) seen.delete(keyFor("main"));
}
const sectionHere = () => [...document.querySelectorAll<HTMLElement>("#app-main [data-keys-here]")].find((s) => s.offsetWidth);

/** What an area selects when it is entered: its last stop, the same one drawn anew, else its natural first. */
export function entry(a: Area): HTMLElement | null {
  const stops = stopsIn(a), was = seen.get(keyFor(a));
  const lines = linesOnly(stops);
  // The player's bar starts on Play / Pause every time, never on its × again.
  if (was && a !== "dialog" && a !== "dock") {
    if (stops.includes(was.el)) return was.el;
    const same = stops.find((s) => nameOf(s) === was.name);
    if (same) return same;
    const rows = lines.filter((s) => s.closest("[data-pick-index]"));
    if (was.index !== null && rows.length) return rows[Math.min(Number(was.index), rows.length - 1)]!;
  }
  const here = a === "main" ? sectionHere() : undefined, inHere = here && lines.find((s) => here.contains(s));
  if (inHere) {
    here.scrollIntoView({ block: "start", behavior: "instant" });
    return inHere;
  }
  return stops.find((s) => s.matches("[data-keys-first]")) ?? lines.find((s) => s.matches("[aria-current], [aria-current] *"))
    ?? (a === "main" ? lines.find((s) => s.matches("[data-pick-index] [data-row-main]")) : undefined) ?? lines[0] ?? null;
}

export function select(el: HTMLElement) {
  hushKeyboard(el);
  el.focus({ preventScroll: true });
  mark(el);
  reveal(boxOf(el), areaOf(el) === "main");
  remember(el);
}

const GAP = 12;
/** Scroll `box` into view, on the page clear of the top bar and the player (measured: a TV's WebView 138 skips a scroll
 *  that only `scroll-margin` asks for). */
function reveal(box: HTMLElement, onPage: boolean) {
  box.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  if (!onPage) return;
  const r = box.getBoundingClientRect();
  const top = (document.querySelector("header[data-pane=bar]")?.getBoundingClientRect().bottom ?? 0) + GAP;
  const bottom = Math.min(innerHeight, ...[...document.querySelectorAll("[data-player-bar][data-pane]")].map((b) => b.getBoundingClientRect().top)) - GAP;
  const by = r.top < top ? r.top - top : r.bottom > bottom ? Math.min(r.bottom - bottom, r.top - top) : 0;
  if (by) pageScroller().scrollBy({ top: by, behavior: "instant" });
}

/** The nearest stop in one direction. Up and down keep the column; left and right stay on the line. */
function nearest(from: HTMLElement, dir: Dir, stops: HTMLElement[]): HTMLElement | null {
  const upDown = dir === "up" || dir === "down";
  const c = boxOf(from).getBoundingClientRect();
  const x = (anchor ??= c.left + Math.min(c.width / 2, 60));
  let best: HTMLElement | null = null, low = Infinity;
  for (const s of stops) {
    if (s === from) continue;
    const r = boxOf(s).getBoundingClientRect();
    const mid = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    let score: number;
    if (upDown) {
      const gap = dir === "down" ? r.top - c.bottom : c.top - r.bottom;
      if (gap < -Math.min(r.height, c.height) / 2) continue;
      const apart = Math.max(0, r.left - c.right, c.left - r.right);
      score = Math.max(0, gap) + apart * 0.6 + Math.max(0, r.left - x, x - r.right) * 0.05;
    } else {
      const over = Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top);
      const gap = dir === "right" ? r.left - c.right : c.left - r.right;
      if (over < Math.min(r.height, c.height) * 0.3 || gap < -Math.min(r.width, c.width) / 2) continue;
      score = Math.max(0, gap) + Math.abs(mid.y - (c.top + c.height / 2)) * 0.5;
    }
    if (score < low) [best, low] = [s, score];
  }
  return best;
}

const NEXT: Record<Area, Partial<Record<Dir, Area[]>>> = {
  bar: { down: ["main", "side"] },
  side: { up: ["bar"], right: ["main"], down: ["dock"] },
  main: { up: ["bar"], left: ["side"], right: ["panel"], down: ["dock"] },
  panel: { up: ["bar"], left: ["main"], down: ["dock"] },
  dock: { up: [] },
  dialog: {},
};

/** Scroll the page instead when the next stop is far away or there is none (Stats, long texts). */
function scrollOn(dir: Dir, next: HTMLElement | null): boolean {
  const box = topDialog() ? null : pageScroller();
  if (!box) return false;
  const step = innerHeight * 0.6, r = next && boxOf(next).getBoundingClientRect();
  if (dir === "down" ? r && r.top < innerHeight + step / 2 : r && r.bottom > -step / 2) return false;
  const was = box.scrollTop;
  box.scrollBy({ top: dir === "down" ? step : -step, behavior: "instant" });
  return Math.abs(box.scrollTop - was) > 2;
}

export function go(from: HTMLElement, dir: Dir) {
  const area = areaOf(from), upDown = dir === "up" || dir === "down";
  if (!upDown) anchor = null;
  const row = rowOf(from), main = row?.querySelector<HTMLElement>("[data-row-main]") ?? null;
  if (row && !upDown) {
    const inRow = rowStops(row), to = inRow[inRow.indexOf(from) + (dir === "right" ? 1 : -1)];
    if (to) return select(to);
  }
  const at = main ?? from;
  const next = nearest(at, dir, linesOnly(stopsIn(area)));
  if (upDown && area === "main" && scrollOn(dir, next)) return;
  if (next) return select(next);
  for (const a of area === "dock" && dir === "up" ? [cameFrom, "main" as const] : (NEXT[area][dir] ?? [])) {
    const to = entry(a);
    if (!to) continue;
    anchor = null;
    return select(to);
  }
}
