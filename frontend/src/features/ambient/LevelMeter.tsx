// Local stand-in until my-you-eye ships LevelMeter.
// Upstream: sadigaxund/my-you-eye#<not filed> (see .dev/port/my-you-eye-notes.md, "Level meter")
import { useEffect, useRef } from "react";
import { analyserNode } from "./voice";

const BARS = 26;

/** Bars that follow Background Sound while `live`; flat otherwise. Heights are set per frame, not through React. */
export function LevelMeter({ live }: { live: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const bars = Array.from(box.current?.children ?? []) as HTMLElement[];
    const flat = () => bars.forEach((b) => (b.style.height = "8%"));
    const an = analyserNode();
    if (!live || !an) return flat();
    const bins = new Uint8Array(an.frequencyBinCount);
    let raf = 0;
    const tick = () => {
      an.getByteFrequencyData(bins);
      bars.forEach((b, i) => (b.style.height = `${Math.max(8, (bins[i + 2] ?? 0) / 2.2)}%`));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      flat();
    };
  }, [live]);
  return (
    <span ref={box} aria-hidden className="flex h-5 items-end gap-0.5">
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} className={`h-[8%] flex-1 rounded-ui-sm ${live ? "bg-primary/70" : "bg-fg/10"}`} />
      ))}
    </span>
  );
}
