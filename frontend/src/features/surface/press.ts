// Raised buttons go down when pressed. A quick tap still shows the whole way down before it comes back (glass.css).
const DOWN_MS = 100;
const RAISED = "button.bg-secondary:not([role=switch]), button.bg-primary, a.bg-secondary";

export function pressButtons(): () => void {
  let held: { el: HTMLElement; at: number } | null = null;
  const down = (e: PointerEvent) => {
    const el = (e.target as Element).closest?.<HTMLElement>(RAISED);
    if (!el || e.button !== 0 || el.matches(":disabled")) return;
    up();
    el.dataset.pressed = "";
    held = { el, at: performance.now() };
  };
  const up = () => {
    if (!held) return;
    const { el, at } = held;
    held = null;
    setTimeout(() => delete el.dataset.pressed, Math.max(0, DOWN_MS - (performance.now() - at)));
  };
  addEventListener("pointerdown", down, true);
  addEventListener("pointerup", up, true);
  addEventListener("pointercancel", up, true);
  return () => {
    up();
    removeEventListener("pointerdown", down, true);
    removeEventListener("pointerup", up, true);
    removeEventListener("pointercancel", up, true);
  };
}
