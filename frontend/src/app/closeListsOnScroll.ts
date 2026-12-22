// An open list or menu closes when the page behind it scrolls: it is drawn outside the page and would lag behind it.
// Closed by an Esc sent to the list itself, which goes no further than the list.
export function closeListsOnScroll(): () => void {
  const scrolled = (e: Event) => {
    if (e.target !== document && e.target !== document.getElementById("app-main")) return;
    for (const el of document.querySelectorAll<HTMLElement>("[data-radix-popper-content-wrapper] > *")) {
      el.addEventListener("keydown", (k) => k.stopPropagation(), { once: true });
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    }
  };
  document.addEventListener("scroll", scrolled, true);
  return () => document.removeEventListener("scroll", scrolled, true);
}
