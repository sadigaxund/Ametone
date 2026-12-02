// One animation loop for the whole backdrop: fog colours gliding, the music pulse, the mist and the ripples.
// Stops while the visuals rest (util/idle.ts) and when nothing on screen moves.
import { useEffect, useRef, type RefObject } from "react";
import { usePlayer } from "@/stores/playerStore";
import { useIdle } from "@/util/idle";
import { coverColours, rainColours, type Rgb } from "./colours";
import { drawMist, MIST_H, MIST_W } from "./mist";
import { pulseNow } from "./pulse";
import { Ripples } from "./ripples";
import type { BackdropPrefs } from "./prefs";

interface Refs {
  root: RefObject<HTMLDivElement | null>;
  mist: RefObject<HTMLCanvasElement | null>;
  ripples: RefObject<HTMLCanvasElement | null>;
}

/** Mist time in seconds, kept across restarts of the loop so the mist never jumps. */
let mistClock = 40;

const css = (c: Rgb) => `rgb(${c.map(Math.round).join(" ")})`;

export function useBackdropLoop(refs: Refs, prefs: BackdropPrefs, rainDropsPerSecond: number, motion: boolean) {
  const awake = useIdle((s) => s.awake);
  const track = usePlayer((s) => s.track);
  const colours = useRef<{ now: Rgb[]; target: Rgb[] } | null>(null);

  // Target colours: Rain Blue, or the cover's (Rain Blue while it loads, for a grey cover, or with nothing playing).
  useEffect(() => {
    const rain = rainColours();
    colours.current ??= { now: rain.map((c) => [...c] as Rgb), target: rain };
    colours.current.target = rain;
    if (prefs.colours !== "cover" || !track) return;
    let live = true;
    void coverColours(track.id, track.updated_at).then((c) => {
      if (live && c && colours.current) colours.current.target = c;
    });
    return () => {
      live = false;
    };
  }, [prefs.colours, track]);

  useEffect(() => {
    const root = refs.root.current;
    if (!root || !colours.current) return;
    const col = colours.current;
    const paint = () => col.now.forEach((c, i) => root.style.setProperty(`--fog-${i + 1}`, css(c)));
    paint();
    const mistCtx = refs.mist.current?.getContext("2d") ?? null;
    const img = mistCtx?.createImageData(MIST_W, MIST_H) ?? null;
    if (mistCtx && img) drawMist(mistCtx, img, mistClock, col.now, 0); // a still frame (reduce motion, resting)
    const ripples = refs.ripples.current && motion ? new Ripples(refs.ripples.current) : null;
    const resize = () => ripples?.resize();
    resize();
    window.addEventListener("resize", resize);
    const moving = awake && (motion || prefs.colours === "cover");
    if (!moving) return () => window.removeEventListener("resize", resize);
    let raf = 0, last = performance.now(), frame = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let changed = false;
      col.now.forEach((c, i) => c.forEach((v, k) => {
        const to = col.target[i]![k]!;
        if (Math.abs(to - v) > 0.5) { c[k] = v + (to - v) * Math.min(1, dt * 1.2); changed = true; }
      }));
      if (changed) paint();
      const pulse = prefs.breathe && motion ? pulseNow(dt) : 0;
      root.style.setProperty("--pulse", pulse.toFixed(3));
      mistClock += dt;
      if (mistCtx && img && motion && frame++ % 2 === 0) drawMist(mistCtx, img, mistClock, col.now, pulse);
      ripples?.frame(dt, rainDropsPerSecond);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      ripples?.clear();
    };
  }, [refs.root, refs.mist, refs.ripples, prefs.fog, prefs.breathe, prefs.colours, prefs.ripples, rainDropsPerSecond, motion, awake]);
}
