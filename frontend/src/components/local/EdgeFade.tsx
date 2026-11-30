// Local stand-in until my-you-eye ships edge fades on sideways scrollers (SegmentedControl scrollable, scroll rows).
// Upstream: my-you-eye issue to file (edge fades on sideways scrollers)
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "my-you-eye";

/**
 * Fades the left/right edge of the first sideways scroller inside it (itself or a descendant), only while there is
 * more content past that edge. Styling: `.edge-fade` in app.css (a mask, so it works over any background).
 */
export function EdgeFade({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const wrap = ref.current;
    if (!wrap) return;
    const find = () =>
      [wrap, ...wrap.querySelectorAll<HTMLElement>("*")].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowX));
    let el = find();
    const update = () => {
      el = el?.isConnected ? el : find();
      const max = el ? el.scrollWidth - el.clientWidth : 0;
      wrap.dataset.fadeStart = String(!!el && el.scrollLeft > 1);
      wrap.dataset.fadeEnd = String(!!el && el.scrollLeft < max - 1);
    };
    update();
    // Scrolling, resizing and content changes (cards or tabs added) all move the edges.
    wrap.addEventListener("scroll", update, { passive: true, capture: true });
    const ro = new ResizeObserver(update);
    ro.observe(wrap);
    const mo = new MutationObserver(update);
    mo.observe(wrap, { childList: true, subtree: true });
    return () => {
      wrap.removeEventListener("scroll", update, { capture: true });
      ro.disconnect();
      mo.disconnect();
    };
  }, []);
  return (
    <div ref={ref} className={cn("edge-fade min-w-0", className)}>
      {children}
    </div>
  );
}
