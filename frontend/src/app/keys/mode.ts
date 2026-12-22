// Moving the selection with arrow keys or a TV remote (NAV-8): on from the start on a TV, on a computer from Tab until
// Esc or a mouse click. `html[data-keys]` is set while it is on (styles/keys.css draws the outline).

/** The Android app says so before the page's scripts run (AmetoneDisplayPlugin). */
export const TV = !!(window as { ametoneTv?: boolean }).ametoneTv;

let on = false;
export const keysOn = () => on;

export function setKeys(next: boolean) {
  if (next === on) return;
  on = next;
  document.documentElement.toggleAttribute("data-keys", on);
  mark(on ? document.activeElement : null);
}

/** The box the outline goes round: a whole row for its main button, the label of a hidden radio, a slider's track. */
export function boxOf(el: Element): HTMLElement {
  if (el.matches("[data-row-main]")) return el.parentElement ?? (el as HTMLElement);
  if (el.matches("input[type=radio], input[type=checkbox]")) return el.closest("label") ?? (el as HTMLElement);
  if (el.matches("[role=slider]")) {
    for (let p = el.parentElement; p; p = p.parentElement) if (p.offsetWidth > 60) return p;
  }
  return el as HTMLElement;
}

/** Put the outline on `el`'s box (null: nowhere). */
export function mark(el: Element | null) {
  const box = on && el && el !== document.body && !el.matches("[role=dialog], [role=alertdialog], [role=menu], [role=listbox]") ? boxOf(el) : null;
  document.querySelectorAll("[data-key-at]").forEach((x) => x !== box && x.removeAttribute("data-key-at"));
  box?.setAttribute("data-key-at", el?.matches("[data-row-main]") ? "row" : "");
}
