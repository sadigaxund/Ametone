// Local stand-in until my-you-eye ships Marquee.
// Upstream: sadigaxund/my-you-eye#63
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { cn } from "my-you-eye";

export interface MarqueeProps {
  children: string;
  /** Scroll speed in px/s. Default 22. */
  speed?: number;
  className?: string;
}

const OVERFLOW_THRESHOLD = 4;
const PAUSE_SECONDS = 2.4;

/** One line of text that ping-pongs only when clipped; pauses on hover/focus; ellipsis under reduced motion. */
export function Marquee({ children, speed = 22, className }: MarqueeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setOver(Math.max(0, el.scrollWidth - el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [children]);

  const scrolling = over > OVERFLOW_THRESHOLD;
  const style = {
    "--marq-dist": `${over}px`,
    "--marq-dur": `${over / speed + PAUSE_SECONDS}s`,
  } as CSSProperties;

  return (
    <div
      ref={ref}
      title={children}
      data-scroll={scrolling}
      tabIndex={scrolling ? 0 : undefined}
      className={cn("local-marquee min-w-0 max-w-full", scrolling && "focus-ring rounded-ui-sm", className)}
      style={style}
    >
      {scrolling ? <span className="local-marquee-run">{children}</span> : children}
    </div>
  );
}
