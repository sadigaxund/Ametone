// The backdrop's drawing loop (2026-12-06: moved off the page): colours gliding, the music, the look, rain and
// ripples. It runs in the backdrop's worker (backdropWorker.ts) on canvases the page handed over, so nothing the page
// does (a tab switch, a long list) can hold a frame back; where a browser cannot hand canvases over it runs on the
// page instead (useBackdropLoop.ts). At most 30 frames a second (it moves slowly), 10 while the window is not
// focused; if frames come late for a few seconds, `share` drops to half (half the rain) until a calm spell.
// The looks draw on an opaque ground (the page colour), so faint colours never round to dark edges.
import type { Rgb } from "./colours";
import { onHit } from "./musicCore";
import { nightSky } from "./looks/aurora";
import { barsLook } from "./looks/bars";
import type { Ctx2D, LookDrawer } from "./looks/common";
import { fogLook } from "./looks/fog";
import { firefliesLook } from "./looks/fireflies";
import { motesLook } from "./looks/motes";
import { wavesLook } from "./looks/waves";
import { Weather } from "./weather";
import type { BackdropPrefs, MusicLook } from "./prefs";

export type Surface = HTMLCanvasElement | OffscreenCanvas;
export interface Surfaces { pattern: Surface | null; sky: Surface | null; weather: Surface | null }

/** What restarts the loop (the rest of the settings apply at the next frame). */
export interface EngineConfig {
  prefs: BackdropPrefs;
  rain: { streaks: number; rings: number };
  motion: boolean;
  awake: boolean;
  phone: boolean;
  bg: Rgb;
}

const css = (c: Rgb) => `rgb(${c.map(Math.round).join(" ")})`;
const isMusicLook = (l: string): l is MusicLook => l === "fog" || l === "fireflies" || l === "aurora" || l === "motes" || l === "waves" || l === "bars";
const raf: (cb: (t: number) => void) => number =
  typeof requestAnimationFrame === "function" ? (cb) => requestAnimationFrame(cb) : (cb) => setTimeout(() => cb(performance.now()), 16) as unknown as number;
const caf = (id: number) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id));

function makeDrawer(p: BackdropPrefs, bars: { mirrored: boolean; height: number }, ridge: { truth: boolean; mirror: boolean }): LookDrawer | null {
  if (p.look === "fog") return fogLook();
  if (p.look === "fireflies") return firefliesLook();
  if (p.look === "motes") return motesLook();
  if (p.look === "waves") return wavesLook(p.waves, ridge);
  if (p.look === "bars") return barsLook(bars);
  return null;
}

export class BackdropEngine {
  private prefs: BackdropPrefs | null = null;
  private col: { now: Rgb[]; target: Rgb[] } | null = null;
  private size = { w: 1, h: 1, dpr: 1 };
  private focused = true;
  /** Shown on screen. Hidden (screen off, app in the background), nothing is drawn at all: frames the screen does
   *  not take piled up in Android's WebView, several GB in seconds (2026-12-06, the app was killed). */
  private visible = true;
  private pauseLoop: (() => void) | null = null;
  private resumeLoop: (() => void) | null = null;
  private stopLoop: (() => void) | null = null;
  private resizeNow: (() => void) | null = null;
  /** Seconds, kept across restarts of the loop so the looks never jump. */
  private clock = 40;
  /** When the last 120 frames were drawn (performance.timeOrigin based ms): a check that frames keep coming. */
  readonly drawn: number[] = [];

  /** `step(spectrum, dt)`: bring the music up to now (`spectrum`: the look reads the 48-point spectrum). */
  constructor(private surfaces: Surfaces, private readonly step: (spectrum: boolean, dt: number) => void) {}

  setSurfaces(s: Surfaces) { this.surfaces = s; }
  setPrefs(p: BackdropPrefs) { this.prefs = p; }
  setFocus(f: boolean) { this.focused = f; }
  setVisible(v: boolean) {
    if (v === this.visible) return;
    this.visible = v;
    if (v) this.resumeLoop?.();
    else this.pauseLoop?.();
  }
  setPalette(target: Rgb[]) {
    this.col ??= { now: target.map((c) => [...c] as Rgb), target };
    this.col.target = target;
  }
  resize(w: number, h: number, dpr: number) {
    this.size = { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)), dpr };
    this.resizeNow?.();
  }
  stop() {
    this.stopLoop?.();
    this.stopLoop = null;
    this.resizeNow = null;
    this.pauseLoop = this.resumeLoop = null;
  }

  /** (Re)start the loop for `c`. */
  start(c: EngineConfig) {
    this.stop();
    this.prefs = c.prefs;
    const col = this.col;
    if (!col) return;
    const { motion, rain } = c;
    const look = c.prefs.look;
    const bars = { mirrored: c.prefs.barsMirrored, height: c.prefs.barsHeight };
    const ridge = { truth: c.prefs.ridgeTrue, mirror: c.prefs.ridgeMirror };
    const drawer = makeDrawer(c.prefs, bars, ridge);
    const pcv = drawer ? this.surfaces.pattern : null;
    const pctx = (pcv?.getContext("2d") ?? null) as Ctx2D | null;
    const scv = look === "aurora" ? this.surfaces.sky : null;
    let sky: ReturnType<typeof nightSky> = null;
    try {
      sky = scv ? nightSky(scv) : null;
    } catch (e) {
      console.error("Ametone aurora:", e); // a shader the device refuses: no aurora (the cause lands in the log)
    }
    const wcv = this.surfaces.weather;
    const weather = wcv && motion && (rain.streaks || rain.rings) ? new Weather(wcv) : null;
    weather?.setRain(rain.streaks);
    const bg = c.bg;
    // The sky is drawn per pixel: half size on phones and when frames come late (stretched smoothly, it is soft).
    let skyScale = c.phone ? 0.5 : 1;
    const resize = () => {
      const { w, h, dpr } = this.size;
      weather?.resize(w, h, dpr);
      if (pcv) {
        pcv.width = w;
        pcv.height = h;
      }
      if (scv) {
        scv.width = Math.max(1, Math.round(w * skyScale));
        scv.height = Math.max(1, Math.round(h * skyScale));
      }
    };
    this.resizeNow = resize;
    const frame = (dt: number) => {
      const p = this.prefs!;
      bars.mirrored = p.barsMirrored;
      bars.height = p.barsHeight;
      ridge.truth = p.ridgeTrue;
      ridge.mirror = p.ridgeMirror;
      const ml = isMusicLook(look) ? look : null;
      const reaction = motion && ml ? p.reaction[ml] : 0;
      if (motion) this.step(look === "bars" || (look === "waves" && p.waves === "ridgeline" && p.ridgeTrue), dt);
      if (pctx && pcv && drawer && ml) {
        pctx.globalCompositeOperation = "source-over";
        pctx.fillStyle = css(bg);
        pctx.fillRect(0, 0, pcv.width, pcv.height);
        // A look that fails on an odd frame (a canvas with no size yet) skips the frame (2026-12-06: Bars with a
        // zero-width window stopped the app).
        try {
          drawer.draw({ x: pctx, w: pcv.width, h: pcv.height, t: motion ? this.clock : 0, dt: motion ? dt : 0, pal: col.now, bg, amount: p.amount[ml], reaction });
        } catch (e) {
          if (import.meta.env.DEV) console.warn("backdrop look", e);
        }
      }
      sky?.draw(motion ? dt : 0, col.now, bg, { curtains: p.amount.aurora, position: p.auroraPosition, spread: p.auroraSpread, reaction });
    };
    resize();
    frame(0); // a still frame (reduce motion, resting)
    const offHit = onHit((k) => {
      const p = this.prefs!;
      const ml = isMusicLook(look) ? look : null;
      if (!ml || !motion) return;
      const reaction = p.reaction[ml];
      if (reaction <= 0) return;
      drawer?.hit?.(k, { w: pcv?.width ?? this.size.w, h: pcv?.height ?? this.size.h, amount: p.amount[ml], reaction });
      sky?.hit(k, reaction);
    });
    if (!(c.awake && (motion || c.prefs.accent === "cover" || c.prefs.accent === "rgb"))) {
      this.stopLoop = offHit;
      return;
    }
    // Pacing: the browser's own rate from consecutive frames; late frames for 3 s halve the share.
    let id = 0, guard: ReturnType<typeof setTimeout> | undefined, prev = performance.now(), last = 0, slowFor = 0, calmFor = 0, share = 1;
    // A frame that does not come in 40 ms is drawn on a timer: the Honor 400 Pro's WebView once stopped giving the
    // backdrop's thread animation frames altogether (after a track change, 2026-12-06), and the look stood still.
    const schedule = () => {
      id = raf(tick);
      clearTimeout(guard);
      guard = setTimeout(() => {
        caf(id);
        tick(performance.now());
      }, 40);
    };
    const tick = (now: number) => {
      if (!running) return;
      schedule();
      const gap = now - prev;
      prev = now;
      if (gap > 42) {
        slowFor += gap;
        calmFor = 0;
      } else {
        calmFor += gap;
        if (calmFor > 1500) slowFor = 0;
      }
      if (slowFor > 3000) share = 0.5;
      else if (calmFor > 10000) share = 1;
      const fps = this.focused ? 30 : 10;
      if (now - last < 1000 / fps - 4) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      col.now.forEach((cc, i) => cc.forEach((v, k) => {
        const to = col.target[i]![k]!;
        if (Math.abs(to - v) > 0.5) cc[k] = v + (to - v) * Math.min(1, dt * 1.2);
      }));
      if (scv && share < 1 && skyScale > 0.5) {
        skyScale = 0.5;
        resize();
      }
      if (motion) this.clock += dt;
      frame(dt);
      this.drawn.push(performance.timeOrigin + now);
      if (this.drawn.length > 120) this.drawn.shift();
      weather?.frame(dt, share, rain.rings);
    };
    let running = false;
    this.pauseLoop = () => {
      if (!running) return;
      running = false;
      caf(id);
      clearTimeout(guard);
    };
    this.resumeLoop = () => {
      if (running) return;
      running = true;
      prev = last = performance.now(); // no catching up on the time away
      schedule();
    };
    if (this.visible) this.resumeLoop();
    this.stopLoop = () => {
      this.pauseLoop?.();
      offHit();
      weather?.clear();
    };
  }
}
