import { useEffect, useRef } from "react";
import { calm } from "./performance";

const PX_PER_S = 70;

/** A field's text while nobody types in it (`.glide-field` in styles/app.css): one line that fades out at its end. When it
 *  changes, or the pointer or the focus comes to the field, it glides once to its end and back. */
export function GlideText({ children }: { children: string }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = box.current, text = el?.firstElementChild as HTMLElement | null, field = el?.parentElement;
    if (!el || !text || !field) return;
    let run: Animation | null = null;
    const fit = () => el.toggleAttribute("data-long", text.offsetWidth > el.clientWidth + 1);
    const glide = () => {
      const over = text.offsetWidth - el.clientWidth;
      if (over <= 1 || calm() || run?.playState === "running") return;
      const there = `translateX(${-over - 28}px)`; // past the faded end
      const move = (over / PX_PER_S) * 1000 + 300, total = 2 * move + 900;
      run = text.animate([{ transform: "none" }, { transform: there, offset: move / total }, { transform: there, offset: (move + 900) / total }, { transform: "none" }], { duration: total, easing: "ease-in-out" });
    };
    fit();
    const t = setTimeout(glide, 600);
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    field.addEventListener("pointerenter", glide);
    field.addEventListener("focusin", glide);
    return () => {
      clearTimeout(t);
      run?.cancel();
      seen.disconnect();
      field.removeEventListener("pointerenter", glide);
      field.removeEventListener("focusin", glide);
    };
  }, [children]);
  return <span ref={box} aria-hidden data-glide><span>{children}</span></span>;
}
