// The page's side of the backdrop: hands its canvases to the worker and sends it what it needs. A browser that cannot
// hand canvases over draws on the page with the same engine.
import { LOW_MEMORY } from "@/app/lowMemory";
import { useEffect, useRef, type RefObject } from "react";
import { useIdle } from "@/util/idle";
import { isPhoneUi } from "@/app/uiScale";
import { allAudio, getAudio } from "@/features/player/engine";
import { usePlayer } from "@/stores/playerStore";
import { rainColours, toRgb } from "./colours";
import { useColour } from "./accent";
import { BackdropEngine, type Surfaces } from "./engine";
import { onLiveFrame } from "./live";
import { useGround } from "@/features/surface/ground";
import { loadAnalysis, stepMusic } from "./music";
import type { ToWorker } from "./backdropWorker";
import type { BackdropPrefs } from "./prefs";

interface Refs {
  root: RefObject<HTMLDivElement | null>;
  pattern: RefObject<HTMLCanvasElement | null>;
  sky: RefObject<HTMLCanvasElement | null>;
  weather: RefObject<HTMLCanvasElement | null>;
}

/** `localStorage["ametone.backdrop.thread"] = "page"` keeps the drawing on the page (for comparing). */
const forcePage = (() => { try { return localStorage.getItem("ametone.backdrop.thread") === "page"; } catch { return false; } })();
const offThread = !forcePage && typeof OffscreenCanvas !== "undefined" && typeof HTMLCanvasElement !== "undefined" && "transferControlToOffscreen" in HTMLCanvasElement.prototype;

let worker: Worker | null = null;
function thread(): Worker {
  worker ??= new Worker(new URL("./backdropWorker.ts", import.meta.url), { type: "module" });
  return worker;
}

/** The times of the backdrop's last frames (ms since the epoch): for checking that it keeps drawing. */
export function backdropFrames(): Promise<number[]> {
  if (!offThread) return Promise.resolve([...page().drawn]);
  return backdropReport().then((r) => r.drawn);
}

/** The backdrop thread's report: its last frames and what it knows of the music. */
export function backdropReport(): Promise<{ drawn: number[]; music?: unknown }> {
  if (!offThread) return Promise.resolve({ drawn: [...page().drawn] });
  return new Promise((ok) => {
    const w = thread();
    const on = (e: MessageEvent<{ type: string; drawn: number[]; music?: unknown }>) => {
      if (e.data?.type !== "frames") return;
      w.removeEventListener("message", on);
      ok(e.data);
    };
    w.addEventListener("message", on);
    w.postMessage({ type: "frames" } satisfies ToWorker);
  });
}
// The check is reachable from the console and test scripts.
Object.assign(globalThis, { ametoneBackdropFrames: backdropFrames, ametoneBackdropReport: backdropReport });
/** The page's own engine, where canvases cannot be handed over. */
let pageEngine: BackdropEngine | null = null;
const page = () => (pageEngine ??= new BackdropEngine({ pattern: null, sky: null, weather: null }, (spectrum) => stepMusic(spectrum)));

/** Tell the backdrop: the worker, or the page's engine. */
function post(m: ToWorker, transfer: Transferable[] = []) {
  if (offThread) return thread().postMessage(m, transfer);
  const e = page();
  if (m.type === "prefs") e.setPrefs(m.prefs);
  else if (m.type === "palette") e.setPalette(m.colours);
  else if (m.type === "ground") e.setGround(m.bg);
  else if (m.type === "size") e.resize(m.w, m.h, m.dpr, m.low);
  else if (m.type === "focus") e.setFocus(m.focused);
  else if (m.type === "visible") e.setVisible(m.visible);
  else if (m.type === "stop") e.stop();
}

/** Each canvas is handed over once; later starts name it by its id. */
const handed = new WeakMap<HTMLCanvasElement, number>();
let nextId = 1;
function hand(el: HTMLCanvasElement | null): number | null {
  if (!el) return null;
  let id = handed.get(el);
  if (id == null) {
    id = nextId++;
    handed.set(el, id);
    const canvas = el.transferControlToOffscreen();
    post({ type: "canvas", id, canvas }, [canvas]);
  }
  return id;
}

/** The player's clock and the track's analysis, for the worker's music (the logo's runs on the page). */
function bridgeMusic(spectrumWanted: () => boolean) {
  const clock = () => {
    const { track } = usePlayer.getState();
    const el = getAudio(); // a crossfade swaps the element
    // The sound itself decides (not the shown state, which once disagreed with it).
    post({ type: "clock", t: track ? el.currentTime : 0, playing: !!track && !el.paused, at: performance.timeOrigin + performance.now() });
  };
  let key = "", spec = false, has = false, at = 0;
  const analysis = () => {
    const { track, playing } = usePlayer.getState();
    const k = track ? `${track.id}@${track.updated_at}` : "", want = spectrumWanted() || (k === key && spec);
    // Without an analysis (it failed, e.g. the server was away), ask again every 10 s while the track plays.
    const retry = !!track && playing && !has && performance.now() - at > 10_000;
    if (k === key && want === spec && !retry) return;
    if (k !== key) post({ type: "analysis", analysis: null });
    key = k;
    spec = want;
    has = false;
    at = performance.now();
    if (track) void loadAnalysis(track, want).then((a) => { if (key === k) { has = !!a; post({ type: "analysis", analysis: a }); } });
  };
  // timeupdate (about 4 a second) keeps the worker's clock true; the rest are the jumps.
  const events = ["play", "playing", "pause", "seeked", "ratechange", "timeupdate", "emptied", "loadedmetadata"];
  // Both elements (crossfade.ts): the clock reads the playing one either way.
  const onEvent = () => { clock(); analysis(); }; // analysis(): a missing one is asked for again (10 s apart)
  for (const el of allAudio()) events.forEach((ev) => el.addEventListener(ev, onEvent));
  const off = usePlayer.subscribe((s, was) => {
    if (s.track !== was.track || s.playing !== was.playing) {
      clock();
      analysis();
    }
  });
  // Import's preview, measured as it plays, takes over while it plays.
  const offLive = onLiveFrame((frame, hits) => post({ type: "live", frame, hits }));
  clock();
  analysis();
  return {
    analysis,
    stop: () => {
      for (const el of allAudio()) events.forEach((ev) => el.removeEventListener(ev, onEvent));
      off();
      offLive();
    },
  };
}

export function useBackdropLoop(refs: Refs, prefs: BackdropPrefs, rain: { streaks: number; rings: number }, motion: boolean) {
  const awake = useIdle((s) => s.awake);
  const palette = useColour((s) => s.palette);
  const ground = useGround();
  const live = useRef(prefs);
  const music = useRef<ReturnType<typeof bridgeMusic> | null>(null);
  // Settings apply at the next frame, without restarting the loop.
  useEffect(() => {
    live.current = prefs;
    post({ type: "prefs", prefs });
    music.current?.analysis(); // a look that reads the spectrum may have come
  }, [prefs]);
  useEffect(() => post({ type: "palette", colours: palette ?? rainColours() }), [palette]);
  useEffect(() => post({ type: "ground", bg: toRgb(ground ?? (getComputedStyle(document.documentElement).getPropertyValue("--bg-plain").trim() || "#15171c")) }), [ground]);
  useEffect(() => {
    const size = () => post({ type: "size", w: innerWidth, h: innerHeight, dpr: LOW_MEMORY ? 1 : devicePixelRatio || 1, low: LOW_MEMORY });
    const focus = () => post({ type: "focus", focused: document.hasFocus() });
    // Hidden (screen off, app or tab in the background): the backdrop stops drawing until it shows again.
    const visible = () => post({ type: "visible", visible: document.visibilityState === "visible" });
    size();
    focus();
    visible();
    addEventListener("resize", size);
    addEventListener("focus", focus);
    addEventListener("blur", focus);
    document.addEventListener("visibilitychange", visible);
    addEventListener("pagehide", visible);
    addEventListener("pageshow", visible);
    return () => {
      removeEventListener("resize", size);
      removeEventListener("focus", focus);
      removeEventListener("blur", focus);
      document.removeEventListener("visibilitychange", visible);
      removeEventListener("pagehide", visible);
      removeEventListener("pageshow", visible);
    };
  }, []);
  useEffect(() => {
    if (!offThread) return;
    const p = () => live.current;
    music.current = bridgeMusic(() => p().look === "bars" || (p().look === "waves" && p().waves === "ridgeline" && p().ridgeTrue));
    return () => {
      music.current?.stop();
      music.current = null;
    };
  }, []);

  useEffect(
    () => {
      if (!refs.root.current) return;
      const config = { prefs: live.current, rain, motion, awake, phone: isPhoneUi() };
      if (offThread) {
        post({ type: "start", config, ids: { pattern: hand(refs.pattern.current), sky: hand(refs.sky.current), weather: hand(refs.weather.current) } });
      } else {
        const surfaces: Surfaces = { pattern: refs.pattern.current, sky: refs.sky.current, weather: refs.weather.current };
        page().setSurfaces(surfaces);
        page().start(config);
      }
      return () => post({ type: "stop" });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the loop restarts on these; refs are read when it starts
    [refs.root, refs.pattern, refs.sky, refs.weather, prefs.look, prefs.waves, prefs.barsMirrored, rain.streaks, rain.rings, motion, awake],
  );
}
