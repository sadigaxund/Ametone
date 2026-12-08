// A menu or popover whose button has a tooltip (owner, 2026-12-08: closing a menu brought the tooltip up, and it
// needed one more click to go away). my-you-eye's Tooltip opens on two things that follow a close:
// - the focus the menu gives back to its button: closed by the mouse (a pick, or a click outside) the focus is not
//   given back; closed from the keyboard (Escape, Enter) it is, as usual;
// - the next pointer movement over the button (the menu blocked pointer events while open): after a close by a click
//   on the button itself, its movements are held back from the tooltip until the pointer leaves the button.
// Upstream note: .dev/port/my-you-eye-notes.md, "Tooltip opens after its menu closes".
let pointer = false;
let lastDown: Element | null = null;
let quiet: Element | null = null;

if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", (e) => {
    pointer = true;
    // While a menu is open the page takes no pointer events, so the click that closes it lands on the page, not the
    // button: keep the last button pressed, the one that opened it.
    const b = e.target instanceof Element ? e.target.closest("button") : null;
    if (b) lastDown = b;
  }, true);
  window.addEventListener("keydown", () => (pointer = false), true);
  // Runs before React's handlers: a prevented move is skipped by the tooltip's trigger (Radix composeEventHandlers).
  window.addEventListener("pointermove", (e) => {
    if (!quiet) return;
    if (e.target instanceof Node && quiet.contains(e.target)) e.preventDefault();
    else quiet = null;
  }, true);
}

/** `onCloseAutoFocus` for DropdownMenuContent / PopoverContent. */
export const keepTooltipShut = (e: Event) => {
  if (!pointer) return;
  e.preventDefault();
  quiet = lastDown;
};
