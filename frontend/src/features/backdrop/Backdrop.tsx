import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useRain } from "@/app/rain";
import { startIdle, useIdle } from "@/util/idle";
import { MIST_H, MIST_W } from "./mist";
import { useBackdrop } from "./prefs";
import { useBackdropLoop } from "./useBackdropLoop";

/** Streaks per rain level: Drizzle about half of Steady; ripples land at a matching rate. */
const COUNT = { off: 0, drizzle: 22, steady: 44 } as const;
const RIPPLES_PER_SECOND = { off: 0, drizzle: 2, steady: 4 } as const;

/** A fixed, repeatable spread (not Math.random: the same rain on every render and reload). */
const rnd = (i: number, k: number) => ((((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1);

let grainUrl = "";
/** One still tile of fine noise: laid over the fog it hides the colour steps of faint gradients. */
function grain(): string {
  if (grainUrl) return grainUrl;
  const c = document.createElement("canvas");
  c.width = c.height = 160;
  const x = c.getContext("2d");
  if (!x) return "";
  const d = x.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = Math.random() * 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  return (grainUrl = c.toDataURL());
}

const reduceQuery = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
const useMotion = () =>
  useSyncExternalStore(
    (cb) => (reduceQuery?.addEventListener("change", cb), () => reduceQuery?.removeEventListener("change", cb)),
    () => !reduceQuery?.matches,
  );

/**
 * The look behind the page (docs/background-design.md): fog (Still, Glow or Mist, in Rain Blue or the cover's
 * colours, brightening on the music's peaks), a fine grain, rain streaks and ripples along the bottom. One fixed layer
 * under everything; cards and panels are opaque, so text contrast stays as it is. Rests while the page is hidden or
 * idle without focus (util/idle.ts); nothing moves under "reduce motion".
 */
export function Backdrop() {
  const prefs = useBackdrop();
  const rain = useRain();
  const motion = useMotion();
  const awake = useIdle((s) => s.awake);
  const root = useRef<HTMLDivElement>(null);
  const mist = useRef<HTMLCanvasElement>(null);
  const ripples = useRef<HTMLCanvasElement>(null);
  useEffect(startIdle, []);
  const drops = useMemo(
    () =>
      Array.from({ length: COUNT[rain] }, (_, i) => ({
        left: `${(rnd(i, 1) * 110).toFixed(1)}%`,
        height: `${Math.round(40 + rnd(i, 2) * 50)}px`,
        animationDuration: `${(6 + rnd(i, 3) * 5).toFixed(2)}s`,
        animationDelay: `${(-rnd(i, 4) * 11).toFixed(2)}s`,
        opacity: 0.5 + rnd(i, 5) * 0.5,
      })),
    [rain],
  );
  const showRipples = prefs.ripples && rain !== "off" && motion;
  useBackdropLoop({ root, mist, ripples }, prefs, showRipples ? RIPPLES_PER_SECOND[rain] : 0, motion);
  if (prefs.fog === "off" && rain === "off") return null;
  return (
    <div ref={root} aria-hidden className={`backdrop${awake ? "" : " is-resting"}`}>
      {prefs.fog === "still" && <div className="fog-still" />}
      {prefs.fog === "glow" && (
        <div className="fog-glow">
          <i className="fog-blob" /><i className="fog-blob" /><i className="fog-blob" /><i className="fog-blob" />
        </div>
      )}
      {prefs.fog === "mist" && <canvas ref={mist} className="fog-mist" width={MIST_W} height={MIST_H} />}
      {prefs.fog !== "off" && <div className="fog-grain" style={{ backgroundImage: `url(${grain()})` }} />}
      {drops.map((style, i) => <i key={i} className="rain-drop" style={style} />)}
      {showRipples && <canvas ref={ripples} />}
    </div>
  );
}
