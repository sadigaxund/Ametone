/**
 * For a dialog/popover's `onEscapeKeyDown`: Escape first closes an open suggestion list (a focused combobox with
 * `aria-expanded="true"`), not the whole dialog. The dialog's listener runs first (capture), so it has to step aside.
 * Workaround for sadigaxund/my-you-eye#124.
 */
export function keepOpenWhileSuggesting(e: KeyboardEvent) {
  const el = document.activeElement;
  if (el instanceof HTMLElement && el.getAttribute("role") === "combobox" && el.getAttribute("aria-expanded") === "true") e.preventDefault();
}
