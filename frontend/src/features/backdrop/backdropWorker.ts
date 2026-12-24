// The backdrop's own thread: it draws on the canvases the page handed over, so a busy page never holds a frame back.
// The page sends settings, colours, size, focus, the player's clock and the track's analysis (bridge.ts).
import { BackdropEngine, type EngineConfig } from "./engine";
import { currentAnalysis, isLive, liveHit, music, setAnalysis, setLive, stepCore, type Analysis, type HitKind, type LiveFrame } from "./musicCore";
import type { Rgb } from "./colours";
import type { BackdropPrefs } from "./prefs";

export type ToWorker =
  | { type: "canvas"; id: number; canvas: OffscreenCanvas }
  | { type: "start"; config: EngineConfig; ids: { pattern: number | null; sky: number | null; weather: number | null } }
  | { type: "prefs"; prefs: BackdropPrefs }
  | { type: "palette"; colours: Rgb[] }
  /** The page's ground colour, drawn under the looks. */
  | { type: "ground"; bg: Rgb }
  | { type: "size"; w: number; h: number; dpr: number; low: boolean }
  | { type: "focus"; focused: boolean }
  /** On screen or not (screen off, app in the background): hidden, nothing is drawn. */
  | { type: "visible"; visible: boolean }
  /** The player at `t` seconds, playing or not, as of `at` (ms since the epoch, performance.timeOrigin based). */
  | { type: "clock"; t: number; playing: boolean; at: number }
  | { type: "analysis"; analysis: Analysis | null }
  /** Music measured as it plays (Import's preview, live.ts): this frame and the hits in it; null when it stops. */
  | { type: "live"; frame: LiveFrame | null; hits: HitKind[] }
  | { type: "stop" }
  /** Answered with the times of the last frames drawn (a check that a busy page does not hold frames back). */
  | { type: "frames" };

const canvases = new Map<number, OffscreenCanvas>();
let clock = { t: 0, playing: false, at: 0 };
const now = () => performance.timeOrigin + performance.now();
/** The player's position now, carried forward from the page's last word (so a busy page does not stall it). */
const position = () => (clock.playing ? clock.t + Math.max(0, now() - clock.at) / 1000 : clock.t);

const engine = new BackdropEngine({ pattern: null, sky: null, weather: null }, (_spectrum, dt) => stepCore(position(), clock.playing, dt));

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  switch (m.type) {
    case "canvas":
      canvases.set(m.id, m.canvas);
      break;
    case "start": {
      const get = (id: number | null) => (id == null ? null : canvases.get(id) ?? null);
      // Canvases the page no longer shows are let go.
      const keep = new Set([m.ids.pattern, m.ids.sky, m.ids.weather]);
      for (const id of [...canvases.keys()]) if (!keep.has(id)) canvases.delete(id);
      engine.setSurfaces({ pattern: get(m.ids.pattern), sky: get(m.ids.sky), weather: get(m.ids.weather) });
      engine.start(m.config);
      break;
    }
    case "prefs":
      engine.setPrefs(m.prefs);
      break;
    case "palette":
      engine.setPalette(m.colours);
      break;
    case "ground":
      engine.setGround(m.bg);
      break;
    case "size":
      engine.resize(m.w, m.h, m.dpr, m.low);
      break;
    case "focus":
      engine.setFocus(m.focused);
      break;
    case "visible":
      engine.setVisible(m.visible);
      break;
    case "clock":
      clock = { t: m.t, playing: m.playing, at: m.at };
      break;
    case "analysis":
      setAnalysis(m.analysis);
      break;
    case "live":
      setLive(m.frame);
      m.hits.forEach(liveHit);
      break;
    case "stop":
      engine.stop();
      break;
    case "frames":
      self.postMessage({ type: "frames", drawn: engine.drawn, music: { live: isLive(), playing: music.playing, t: music.t, energy: music.energy, analysis: !!currentAnalysis(), spectrum: !!currentAnalysis()?.spec } });
      break;
  }
};
