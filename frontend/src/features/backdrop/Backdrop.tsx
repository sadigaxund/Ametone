import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useRain } from "@/app/rain";
import { startIdle, useIdle } from "@/util/idle";
import { MIST_H, MIST_W } from "./mist";
import { useBackdrop } from "./prefs";
import { useBackdropLoop } from "./useBackdropLoop";
import { ImageLayer } from "./ImageLayer";

/** Streaks per rain level: Drizzle about half of Steady; ripples land at a matching rate. */
const COUNT = { off: 0, drizzle: 22, steady: 44 } as const;
const RIPPLES_PER_SECOND = { off: 0, drizzle: 2, steady: 4 } as const;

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
 * The look behind the page (docs/background-design.md; looks since 2026-12-04): fog (Still, Glow or Mist), Aurora,
 * Motes or Waves, in Rain Blue or the cover's colours, reacting to the music (gently, or by lows, mids and highs);
 * a fine grain; rain streaks and ripples in one canvas. One fixed layer under everything; cards and panels are
 * opaque, so text contrast stays as it is. Rests while the page is hidden or idle without focus (util/idle.ts);
 * nothing moves under "reduce motion".
 */
export function Backdrop() {
  const prefs = useBackdrop();
  const rain = useRain();
  const motion = useMotion();
  const awake = useIdle((s) => s.awake);
  const root = useRef<HTMLDivElement>(null);
  const mist = useRef<HTMLCanvasElement>(null);
  const pattern = useRef<HTMLCanvasElement>(null);
  const weather = useRef<HTMLCanvasElement>(null);
  useEffect(startIdle, []);
  const rings = prefs.ripples && rain !== "off" && motion ? RIPPLES_PER_SECOND[rain] : 0;
  const streaks = motion ? COUNT[rain] : 0;
  const drops = useMemo(() => ({ streaks, rings }), [streaks, rings]);
  useBackdropLoop({ root, mist, pattern, weather }, prefs, drops, motion);
  const look = prefs.look;
  if (look === "none" && rain === "off") return null;
  return (
    <div ref={root} aria-hidden className={`backdrop${awake ? "" : " is-resting"}`}>
      {look === "image" && <ImageLayer />}
      {look === "fog" && prefs.fog === "still" && <div className="fog-still" />}
      {look === "fog" && prefs.fog === "mist" && <canvas ref={mist} className="fog-mist" width={MIST_W} height={MIST_H} />}
      {(look === "aurora" || look === "motes" || look === "waves" || (look === "fog" && prefs.fog === "glow")) && (
        <canvas ref={pattern} key={look === "fog" ? "glow" : look} className="backdrop-pattern" />
      )}
      {look !== "none" && look !== "image" && <div className="fog-grain" style={{ backgroundImage: `url(${grain()})` }} />}
      {(streaks > 0 || rings > 0) && <canvas ref={weather} />}
    </div>
  );
}
