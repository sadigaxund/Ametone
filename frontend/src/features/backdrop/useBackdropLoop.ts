// One animation loop for the whole backdrop: colours gliding, the music (music.ts), the look, rain and ripples. Paced by
// pace.ts (30 fps at most, slower while you work or the window is in the background, lighter if the browser
// struggles). Stops while the visuals rest (util/idle.ts). The looks draw on an opaque ground (the page colour), so
// faint colours never round to dark edges.
import { useEffect, useRef, type RefObject } from "react";
import { usePlayer } from "@/stores/playerStore";
import { useIdle } from "@/util/idle";
import { isPhoneUi } from "@/app/uiScale";
import { coverColours, rainColours, toRgb, type Rgb } from "./colours";
import { Pacer } from "./pace";
import { onHit, stepMusic } from "./music";
import { nightSky } from "./looks/aurora";
import { barsLook } from "./looks/bars";
import type { LookDrawer } from "./looks/common";
import { fogLook } from "./looks/fog";
import { motesLook } from "./looks/motes";
import { wavesLook } from "./looks/waves";
import { Weather } from "./weather";
import type { BackdropPrefs, MusicLook } from "./prefs";

interface Refs {
  root: RefObject<HTMLDivElement | null>;
  pattern: RefObject<HTMLCanvasElement | null>;
  sky: RefObject<HTMLCanvasElement | null>;
  weather: RefObject<HTMLCanvasElement | null>;
}

/** Time in seconds, kept across restarts of the loop so the looks never jump. */
let clock = 40;

const css = (c: Rgb) => `rgb(${c.map(Math.round).join(" ")})`;
const isMusicLook = (l: string): l is MusicLook => l === "fog" || l === "aurora" || l === "motes" || l === "waves" || l === "bars";

export function useBackdropLoop(refs: Refs, prefs: BackdropPrefs, rain: { streaks: number; rings: number }, motion: boolean) {
  const awake = useIdle((s) => s.awake);
  const track = usePlayer((s) => s.track);
  const colours = useRef<{ now: Rgb[]; target: Rgb[] } | null>(null);
  const live = useRef(prefs);
  // Amount, Reaction and the rest apply at the next frame, without restarting the loop.
  useEffect(() => {
    live.current = prefs;
  }, [prefs]);

  // Target colours: Rain Blue, or the cover's (Rain Blue while it loads, for a grey cover, or with nothing playing).
  useEffect(() => {
    const blue = rainColours();
    colours.current ??= { now: blue.map((c) => [...c] as Rgb), target: blue };
    colours.current.target = blue;
    if (prefs.colours !== "cover" || !track) return;
    let on = true;
    void coverColours(track.id, track.updated_at).then((c) => {
      if (on && c && colours.current) colours.current.target = c;
    });
    return () => {
      on = false;
    };
  }, [prefs.colours, track, prefs.accent, prefs.accentHue]);

  useEffect(
    () => run(refs, colours.current, live, rain, motion, awake),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the loop restarts on these; refs are read when it starts
    [refs.root, refs.pattern, refs.sky, refs.weather, prefs.look, prefs.waves, prefs.barsMirrored, rain.streaks, rain.rings, motion, awake],
  );
}

function makeDrawer(p: BackdropPrefs, bars: { mirrored: boolean; height: number }): LookDrawer | null {
  if (p.look === "fog") return fogLook();
  if (p.look === "motes") return motesLook();
  if (p.look === "waves") return wavesLook(p.waves);
  if (p.look === "bars") return barsLook(bars);
  return null;
}

/** Start the loop (returns its stop). */
function run(
  refs: Refs,
  col: { now: Rgb[]; target: Rgb[] } | null,
  live: RefObject<BackdropPrefs>,
  rain: { streaks: number; rings: number },
  motion: boolean,
  awake: boolean,
): (() => void) | undefined {
  const root = refs.root.current;
  if (!root || !col) return;
  const prefs = live.current;
  const paint = () => col.now.forEach((c, i) => root.style.setProperty(`--fog-${i + 1}`, css(c)));
  paint();
  const look = prefs.look;
  const bars = { mirrored: prefs.barsMirrored, height: prefs.barsHeight };
  const drawer = makeDrawer(prefs, bars);
  const pcv = drawer ? refs.pattern.current : null;
  const pctx = pcv?.getContext("2d") ?? null;
  let sky: ReturnType<typeof nightSky> = null;
  const scv = look === "aurora" ? refs.sky.current : null;
  try {
    sky = scv ? nightSky(scv) : null;
  } catch (e) {
    console.error("Ametone aurora:", e); // a shader the device refuses: no aurora (the cause lands in the log)
    sky = null;
  }
  const weather = refs.weather.current && motion && (rain.streaks || rain.rings) ? new Weather(refs.weather.current) : null;
  weather?.setRain(rain.streaks);
  const bg = toRgb(getComputedStyle(document.documentElement).getPropertyValue("--color-bg").trim() || "#15171c");
  // The sky is drawn per pixel: half size on phones and when the browser struggles (stretched smoothly, it is soft).
  let skyScale = isPhoneUi() ? 0.5 : 1;
  const resize = () => {
    weather?.resize();
    if (pcv) {
      pcv.width = Math.max(1, innerWidth);
      pcv.height = Math.max(1, innerHeight);
    }
    if (scv) {
      scv.width = Math.max(1, Math.round(innerWidth * skyScale));
      scv.height = Math.max(1, Math.round(innerHeight * skyScale));
    }
  };
  const frame = (dt: number) => {
    const p = live.current;
    bars.mirrored = p.barsMirrored;
    bars.height = p.barsHeight;
    const ml = isMusicLook(look) ? look : null;
    const reaction = motion && ml ? p.reaction[ml] : 0;
    if (motion) stepMusic(dt, look === "bars" || (look === "waves" && (p.waves === "ridge-true" || p.waves === "true-mirror")));
    if (pctx && pcv && drawer && ml) {
      pctx.globalCompositeOperation = "source-over";
      pctx.fillStyle = css(bg);
      pctx.fillRect(0, 0, pcv.width, pcv.height);
      drawer.draw({ x: pctx, w: pcv.width, h: pcv.height, t: motion ? clock : 0, dt: motion ? dt : 0, pal: col.now, bg, amount: p.amount[ml], reaction });
    }
    sky?.draw(motion ? dt : 0, col.now, bg, { curtains: p.amount.aurora, position: p.auroraPosition, spread: p.auroraSpread, reaction });
  };
  resize();
  frame(0); // a still frame (reduce motion, resting)
  window.addEventListener("resize", resize);
  const offHit = onHit((k) => {
    const p = live.current;
    const ml = isMusicLook(look) ? look : null;
    if (!ml || !motion) return;
    const reaction = p.reaction[ml];
    if (reaction <= 0) return;
    drawer?.hit?.(k, { w: pcv?.width ?? innerWidth, h: pcv?.height ?? innerHeight, amount: p.amount[ml], reaction });
    sky?.hit(k, reaction);
  });
  const moving = awake && (motion || prefs.colours === "cover");
  if (!moving) {
    return () => {
      offHit();
      window.removeEventListener("resize", resize);
    };
  }
  const pacer = new Pacer();
  let raf = 0, prev = performance.now();
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const gap = now - prev;
    prev = now;
    const dt = pacer.step(now, gap);
    if (!dt) return;
    let changed = false;
    col.now.forEach((c, i) => c.forEach((v, k) => {
      const to = col.target[i]![k]!;
      if (Math.abs(to - v) > 0.5) {
        c[k] = v + (to - v) * Math.min(1, dt * 1.2);
        changed = true;
      }
    }));
    if (changed) paint();
    if (scv && pacer.share < 1 && skyScale > 0.5) {
      skyScale = 0.5;
      resize();
    }
    if (motion) clock += dt;
    frame(dt);
    weather?.frame(dt, pacer.share, rain.rings);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    offHit();
    window.removeEventListener("resize", resize);
    weather?.clear();
  };
}
