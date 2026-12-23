// What the arrows can select, and the areas they move in (top bar, sidebar, page, player, an open dialog).
import { boxOf } from "./mode";

export type Area = "bar" | "side" | "main" | "panel" | "dock" | "dialog";

const FOCUSABLE = 'a[href], button, input, textarea, select, [role=slider], [tabindex="0"]';
const AREA: Record<Exclude<Area, "main" | "dialog">, string> = {
  bar: "header[data-pane=bar]",
  side: 'nav[aria-label="Library sources"], nav[aria-label="Settings sections"]',
  panel: "[data-pane=player]",
  dock: "[data-player-bar][data-pane]",
};

/** The dialog on top, if one is open. */
export const topDialog = () =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')].filter((d) => d.offsetWidth && d.dataset.state !== "closed").at(-1) ?? null;

export function areaOf(el: Element): Area {
  if (topDialog()?.contains(el)) return "dialog";
  for (const a of ["bar", "side", "panel", "dock"] as const) if (el.closest(AREA[a])) return a;
  return "main";
}

/** The row a stop belongs to: the element whose child is the row's main button. */
export const rowOf = (el: Element) => el.closest<HTMLElement>(":has(> [data-row-main])");

function usable(el: HTMLElement): boolean {
  if (el.matches(":disabled, [aria-disabled=true], [aria-hidden=true], input[type=hidden], input[type=file]") || el.closest("[inert], [hidden]")) return false;
  const box = boxOf(el);
  if (box.offsetWidth < 4 || box.offsetHeight < 4) return false;
  // Shown only while the mouse is over it (a card's pin, a row's grip): its menu has the same.
  return typeof box.checkVisibility !== "function" || box.checkVisibility({ opacityProperty: true, visibilityProperty: true });
}

/** Everything selectable in an area, a row's own buttons too; of a long list only the rows near the screen. */
export function stopsIn(area: Area): HTMLElement[] {
  if (area === "main") return pageStops();
  const roots: ParentNode[] = area === "dialog" ? [topDialog()].filter((x) => !!x) : [...document.querySelectorAll(AREA[area])];
  return roots.flatMap((r) => [...r.querySelectorAll<HTMLElement>(FOCUSABLE)]).filter(usable);
}

const ROW = "[data-pick-index]";
const OTHERS = Object.values(AREA).join(", ");
const OUTSIDE_ROWS = `:is(${FOCUSABLE}):not(${ROW} *)`;

function pageStops(): HTMLElement[] {
  // Sign-in and the first start have no `#app-main`: there the page is everything.
  const page = document.getElementById("app-main") ?? document.body, top = topDialog();
  const near = shownLists().flatMap(nearRows);
  return [...page.querySelectorAll<HTMLElement>(OUTSIDE_ROWS), ...near.flatMap((r) => [...r.querySelectorAll<HTMLElement>(FOCUSABLE)])]
    .filter((el) => !top?.contains(el) && !el.closest(OTHERS) && usable(el));
}

/** The rows of each list on screen; the Library stays in the page, hidden, behind the other tabs. */
function shownLists(): HTMLElement[][] {
  const lists = new Map<Element, HTMLElement[]>();
  for (const row of document.querySelectorAll<HTMLElement>(`#app-main ${ROW}`)) {
    const list = lists.get(row.parentElement!);
    if (list) list.push(row);
    else lists.set(row.parentElement!, [row]);
  }
  return [...lists].filter(([list]) => (list as HTMLElement).offsetWidth).map(([, rows]) => rows);
}

/** The rows within a screen and a half of the screen. They stand in order, so the first is found by halving. */
function nearRows(rows: HTMLElement[]): HTMLElement[] {
  const from = -1.5 * innerHeight, to = 2.5 * innerHeight, out: HTMLElement[] = [];
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid]!.getBoundingClientRect().bottom < from) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < rows.length && rows[i]!.getBoundingClientRect().top <= to; i++) out.push(rows[i]!);
  return out;
}

/** The main button of a list's row by its number, or of the last row when the list is shorter. */
export function rowAt(index: number): HTMLElement | null {
  const rows = shownLists().flat();
  return rows[Math.min(index, rows.length - 1)]?.querySelector<HTMLElement>("[data-row-main]") ?? null;
}

/** Still on the page, in its area and selectable. */
export const stillThere = (el: HTMLElement, area: Area) => el.isConnected && areaOf(el) === area && usable(el);

/** A row counts once: its main button, not the ones after it. */
export const linesOnly = (stops: HTMLElement[]) => stops.filter((el) => el.matches("[data-row-main]") || !rowOf(el));

export const rowStops = (row: HTMLElement) => [...row.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(usable);

export const nameOf = (el: Element) => el.getAttribute("aria-label") || (el.textContent ?? "").trim().slice(0, 80);
