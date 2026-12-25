import { useEffect, type RefObject } from "react";
import { pageScroller } from "@/app/pageScroll";
import { calm } from "@/app/performance";

const REST_MS = 140;

/** Import's island on a phone moves out with the page, exactly as far as the page does, and back on scrolling up. Left half
 *  way it goes to the nearer side; at the page's end it is always there. */
export function useScrollAway(ref: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    const page = pageScroller();
    let last = page.scrollTop, away = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const room = () => window.innerHeight - el.offsetTop; // how far down it is out of sight
    const left = () => Math.max(0, page.scrollHeight - page.clientHeight - page.scrollTop);
    const place = (y: number, glide = false) => {
      away = Math.max(0, Math.min(y, room(), left()));
      el.style.transition = glide && !calm() ? "transform var(--duration-normal) var(--ease-out)" : "none";
      el.style.transform = away ? `translateY(${away}px)` : "";
    };
    let held = false; // a finger on the screen: it stays where the finger left it
    const rest = () => { if (!held && away > 0 && away < room()) place(away > room() / 2 ? room() : 0, true); };
    const scroll = (e: Event) => {
      if (e.target !== page && e.target !== document) return; // a list inside the page
      const y = Math.max(0, page.scrollTop);
      place(away + y - last);
      last = y;
      soon();
    };
    const soon = () => { clearTimeout(timer); timer = setTimeout(rest, REST_MS); };
    const touch = (e: TouchEvent) => { held = e.touches.length > 0; if (!held) soon(); };
    const touches = ["touchstart", "touchend", "touchcancel"] as const;
    for (const t of touches) window.addEventListener(t, touch, { capture: true, passive: true });
    const back = () => place(0, true); // a key or a screen reader goes into it
    window.addEventListener("scroll", scroll, { capture: true, passive: true });
    el.addEventListener("focusin", back);
    return () => {
      clearTimeout(timer);
      for (const t of touches) window.removeEventListener(t, touch, { capture: true });
      window.removeEventListener("scroll", scroll, { capture: true });
      el.removeEventListener("focusin", back);
      el.style.transform = el.style.transition = "";
    };
  }, [ref, on]);
}
