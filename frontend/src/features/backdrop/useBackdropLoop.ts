// One animation loop for the whole backdrop: colours gliding, the music (Reacts To Music), the fog or pattern, rain
// and ripples. Paced by pace.ts (30 fps at most, slower while you work or the window is in the background, lighter
// if the browser struggles). Stops while the visuals rest (util/idle.ts) and when nothing on screen moves.
import { useEffect, useRef, type RefObject } from "react";
import { usePlayer } from "@/stores/playerStore";
import { useIdle } from "@/util/idle";
import { coverColours, rainColours, type Rgb } from "./colours";
import { drawMist, MIST_H, MIST_W } from "./mist";
import { Pacer } from "./pace";
import { drawPattern, PATTERN_SCALE, type PatternLook, type React } from "./patterns";
import { bandsNow, pulseNow } from "./pulse";
import { Weather } from "./weather";
import type { BackdropPrefs } from "./prefs";

interface Refs {
  root: RefObject<HTMLDivElement | null>;
  mist: RefObject<HTMLCanvasElement | null>;
  pattern: RefObject<HTMLCanvasElement | null>;
  weather: RefObject<HTMLCanvasElement | null>;
}

/** Time in seconds, kept across restarts of the loop so the mist and patterns never jump. */
let clock = 40;

const css = (c: Rgb) => `rgb(${c.map(Math.round).join(" ")})`;
const isPattern = (look: string): look is PatternLook => look === "glow" || look === "aurora" || look === "motes" || look === "waves";

export function useBackdropLoop(refs: Refs, prefs: BackdropPrefs, rain: { streaks: number; rings: number }, motion: boolean) {
  const awake = useIdle((s) => s.awake);
  const track = usePlayer((s) => s.track);
  const colours = useRef<{ now: Rgb[]; target: Rgb[] } | null>(null);

  // Target colours: Rain Blue, or the cover's (Rain Blue while it loads, for a grey cover, or with nothing playing).
  useEffect(() => {
    const blue = rainColours();
    colours.current ??= { now: blue.map((c) => [...c] as Rgb), target: blue };
    colours.current.target = blue;
    if (prefs.colours !== "cover" || !track) return;
    let live = true;
    void coverColours(track.id, track.updated_at).then((c) => {
      if (live && c && colours.current) colours.current.target = c;
    });
    return () => {
      live = false;
    };
  }, [prefs.colours, track]);

  useEffect(
    () => run(refs.root.current, refs.mist.current, refs.pattern.current, refs.weather.current, colours.current, prefs, rain, motion, awake),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the loop restarts on these; refs are read when it starts
    [refs.root, refs.mist, refs.pattern, refs.weather, prefs.look, prefs.fog, prefs.react, prefs.colours, rain.streaks, rain.rings, motion, awake],
  );
}

/** Start the loop (returns its stop). A plain function: it sizes canvases and mutates the colour glide. */
function run(
  root: HTMLDivElement | null,
  mistCv: HTMLCanvasElement | null,
  pcvIn: HTMLCanvasElement | null,
  weatherCv: HTMLCanvasElement | null,
  col: { now: Rgb[]; target: Rgb[] } | null,
  prefs: BackdropPrefs,
  rain: { streaks: number; rings: number },
  motion: boolean,
  awake: boolean,
): (() => void) | undefined {
  if (!root || !col) return;
    const paint = () => col.now.forEach((c, i) => root.style.setProperty(`--fog-${i + 1}`, css(c)));
    paint();
    // Fog's Glow style is drawn like the other looks.
  const look = prefs.look === "fog" && prefs.fog === "glow" ? "glow" : prefs.look;
    const mistOn = look === "fog" && prefs.fog === "mist";
    const mistCtx = mistOn ? mistCv?.getContext("2d") ?? null : null;
    const img = mistCtx?.createImageData(MIST_W, MIST_H) ?? null;
    const still: React = { pulse: 0, bands: [0, 0, 0] };
    if (mistCtx && img) drawMist(mistCtx, img, clock, col.now, 0); // a still frame (reduce motion, resting)
    const pcv = isPattern(look) ? pcvIn : null;
    const pctx = pcv?.getContext("2d") ?? null;
    const weather = weatherCv && motion && (rain.streaks || rain.rings) ? new Weather(weatherCv) : null;
    weather?.setRain(rain.streaks);
    const resize = () => {
      weather?.resize();
      if (pcv && isPattern(look)) {
        const k = PATTERN_SCALE[look];
        pcv.width = Math.max(1, Math.round(innerWidth * k));
        pcv.height = Math.max(1, Math.round(innerHeight * k));
        if (pctx) drawPattern(look, pctx, pcv.width, pcv.height, clock, 0, col.now, still);
      }
    };
    resize();
    window.addEventListener("resize", resize);
    const moving = awake && (motion || prefs.colours === "cover");
    if (!moving) return () => window.removeEventListener("resize", resize);
    const pacer = new Pacer();
    let raf = 0, prev = performance.now(), frame = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const gap = now - prev;
      prev = now;
      const dt = pacer.step(now, gap);
      if (!dt) return;
      let changed = false;
      col.now.forEach((c, i) => c.forEach((v, k) => {
        const to = col.target[i]![k]!;
        if (Math.abs(to - v) > 0.5) { c[k] = v + (to - v) * Math.min(1, dt * 1.2); changed = true; }
      }));
      if (changed) paint();
      const react: React = !motion || prefs.react === "off"
        ? still
        : prefs.react === "bands"
          ? (() => { const b = bandsNow(dt); return { pulse: (b[0] + b[1] + b[2]) / 3, bands: b }; })()
          : (() => { const p = pulseNow(dt); return { pulse: p, bands: [p, p, p] as [number, number, number] }; })();
      root.style.setProperty("--pulse", react.pulse.toFixed(3));
      if (prefs.react === "bands") react.bands.forEach((v, i) => root.style.setProperty(`--band-${i + 1}`, v.toFixed(3)));
      if (!motion) return;
      clock += dt;
      frame++;
      if (mistCtx && img && (pacer.share === 1 || frame % 2 === 0))
        drawMist(mistCtx, img, clock, col.now, react.pulse, prefs.react === "bands" ? react.bands : undefined);
      if (pctx && pcv && isPattern(look)) drawPattern(look, pctx, pcv.width, pcv.height, clock, dt, col.now, react);
      weather?.frame(dt, pacer.share, rain.rings);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      weather?.clear();
    };
}
