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

/** Everything selectable in an area, a row's own buttons too. */
export function stopsIn(area: Area): HTMLElement[] {
  const roots: ParentNode[] = area === "dialog" ? [topDialog()].filter((x) => !!x) : area === "main" ? [document] : [...document.querySelectorAll(AREA[area])];
  const out = roots.flatMap((r) => [...r.querySelectorAll<HTMLElement>(FOCUSABLE)]).filter(usable);
  // Sign-in and the first start have no `#app-main`: there the page is everything.
  const page = document.getElementById("app-main");
  return area === "main" ? out.filter((el) => (!page || page.contains(el)) && areaOf(el) === "main") : out;
}

/** A row counts once: its main button, not the ones after it. */
export const linesOnly = (stops: HTMLElement[]) => stops.filter((el) => el.matches("[data-row-main]") || !rowOf(el));

export const rowStops = (row: HTMLElement) => [...row.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(usable);

export const nameOf = (el: Element) => el.getAttribute("aria-label") || (el.textContent ?? "").trim().slice(0, 80);
