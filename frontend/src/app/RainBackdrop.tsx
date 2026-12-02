import { useMemo } from "react";
import { useRain } from "./rain";

/** Streaks per level: Drizzle about half of Steady. */
const COUNT = { off: 0, drizzle: 22, steady: 44 } as const;

/** A fixed, repeatable spread (not Math.random: the same rain on every render and reload). */
const rnd = (i: number, k: number) => ((((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1);

/**
 * Rain behind the page (mock "Ametone: colours, logo pair and rain background", 2026-12-02): thin slanted streaks
 * falling slowly and one soft accent glow drifting, in a fixed layer under everything. Cards and panels are opaque,
 * so text contrast stays as it is. Off under "reduce motion"; browsers stop it while the page is hidden (styles in app.css).
 */
export function RainBackdrop() {
  const level = useRain();
  const drops = useMemo(
    () =>
      Array.from({ length: COUNT[level] }, (_, i) => ({
        left: `${(rnd(i, 1) * 110).toFixed(1)}%`,
        height: `${Math.round(40 + rnd(i, 2) * 50)}px`,
        animationDuration: `${(6 + rnd(i, 3) * 5).toFixed(2)}s`,
        animationDelay: `${(-rnd(i, 4) * 11).toFixed(2)}s`,
        opacity: 0.5 + rnd(i, 5) * 0.5,
      })),
    [level],
  );
  if (level === "off") return null;
  return (
    <div aria-hidden className="rain-backdrop">
      <div className="rain-glow" />
      {drops.map((style, i) => <i key={i} className="rain-drop" style={style} />)}
    </div>
  );
}
