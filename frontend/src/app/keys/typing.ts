// Text fields on a TV: moving onto one only selects it, OK opens the keyboard (which takes every key while it is open).
import { TV } from "./mode";

export const TEXT = "textarea, input:not([type=radio]):not([type=checkbox]):not([type=range]):not([type=button])";

let quiet: { el: HTMLElement; was: string | null } | null = null;

function restore() {
  if (!quiet) return;
  const { el, was } = quiet;
  quiet = null;
  if (was === null) el.removeAttribute("inputmode");
  else el.setAttribute("inputmode", was);
}

/** Before an element takes the focus: a text field takes it without the keyboard. */
export function hushKeyboard(el: HTMLElement) {
  if (!TV || quiet?.el === el) return;
  restore();
  if (!el.matches(TEXT)) return;
  quiet = { el, was: el.getAttribute("inputmode") };
  el.setAttribute("inputmode", "none");
}

/** OK on a selected text field: opens the keyboard. False when it is being typed in already. */
export function startTyping(el: HTMLElement): boolean {
  if (quiet?.el !== el) return false;
  restore();
  el.blur();
  el.focus({ preventScroll: true });
  void (globalThis as { Capacitor?: { Plugins?: { AmetoneDisplay?: { showKeyboard?: () => Promise<void> } } } }).Capacitor?.Plugins?.AmetoneDisplay?.showKeyboard?.().catch(() => {});
  return true;
}
