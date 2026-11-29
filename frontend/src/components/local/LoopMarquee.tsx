import { useLayoutEffect, useRef, useState, type HTMLAttributes } from "react";
import { cn } from "my-you-eye";

/*
 * Local stand-in until my-you-eye ships Marquee `loop`.
 * Upstream: sadigaxund/my-you-eye#pending (see .dev/port/my-you-eye-notes.md, not filed)
 * Seam (approved 2026-11-29, option D): faded edges plus an accent dot between the end and the repeat.
 */
interface Props extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** The single line of text. */
  children: string;
  /** Scroll speed in px/s. Default 60: one whole pixel per frame at 60 Hz (half-pixel steps judder, as text snaps to pixels). */
  speed?: number;
}


/** Single line that truncates when it fits or motion is reduced, else scrolls in one direction forever. */
export function LoopMarquee({ children, speed = 60, className, style, ...props }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const sepRef = useRef<HTMLSpanElement>(null);
  const [period, setPeriod] = useState(0); // text width + gap while clipped, else 0
  const [reduced, setReduced] = useState(false);

  useLayoutEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = textRef.current?.offsetWidth ?? el.scrollWidth; // text width: the first copy while looping, else the clipped line
      const sep = sepRef.current?.offsetWidth ?? 0; // the seam between the end and the repeat
      setPeriod(w > el.clientWidth + 1 ? w + sep : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [children, reduced]);

  const scrolling = period > 0 && !reduced;
  return (
    <div
      ref={ref}
      title={children}
      className={cn("block min-w-0 max-w-full overflow-hidden whitespace-nowrap", scrolling ? "loop-marquee-fade" : "truncate", className)}
      style={{ ...style, "--loop-dist": `${period}px`, "--loop-dur": `${period / Math.max(speed, 1)}s` } as React.CSSProperties}
      {...props}
    >
      {scrolling ? (
        <span className="loop-marquee inline-flex items-center will-change-transform">
          <span ref={textRef}>{children}</span>
          <Seam ref={sepRef} />
          <span aria-hidden>{children}</span>
          <Seam />
        </span>
      ) : (
        children
      )}
    </div>
  );
}

/** The seam between the end of the text and its repeat: a small accent dot with even space on both sides. */
function Seam({ ref }: { ref?: React.Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} aria-hidden className="inline-flex shrink-0 items-center px-[1.1em]">
      <span className="size-[0.3em] rounded-full bg-primary" />
    </span>
  );
}
