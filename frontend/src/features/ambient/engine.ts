// Background Sound: plays the chosen mix while no music plays on this device, hands
// over to the music and back, changes mixes in turn or shuffled, and fades out after the idle limit.
import { sendReport } from "@/api/server";
import { create } from "zustand";
import { useConfig } from "@/app/configStore";
import { addSound, othersSound, soundAway, soundStarts, soundStops, useSounds } from "@/app/sounds";
import { useIdleStop } from "@/features/player/idleStop";
import { usePlayer } from "@/stores/playerStore";
import { onInput, startIdle } from "@/util/idle";
import { mixById, MIXES } from "./mixes";
import { setAmbientPrefs, useAmbientPrefs } from "./prefs";
import { audio, keepOnly, setVolume, startVoice, type Voice } from "./voice";

const OUT_FOR_MUSIC = 1.2; // a track starts: the sound gives way
const BACK_AFTER_MS = 1500; // then waits, so a quick pause and play never brings it back
const BACK_FADE = 3;
const PICK_FADE = 1.5;
const NEXT_FADE = 10; // one mix into the next
const IDLE_FADE = 10;

interface AmbientState {
  /** The mix heard now (or fading in); null while silent. */
  playing: string | null;
  /** The mix in turn: the chosen one, or the one the rotation moved to. */
  current: string;
  /** Waiting for its files, or for a first click (browsers start sound only after one). */
  waiting: "" | "loading" | "click";
  /** Silent because the idle limit passed; a pick, or music playing and stopping, clears it. */
  idled: boolean;
  /** Silent by the user's hand (the playing card pressed); a pick clears it. */
  held: boolean;
}

export const useAmbient = create<AmbientState>(() => ({
  playing: null, current: useAmbientPrefs.getState().mix, waiting: "", idled: false, held: false,
}));

let voice: Voice | null = null;
let music = false;
let call = false; // the system took the sound: silent until it comes back or a mix is picked
let backTimer: ReturnType<typeof setTimeout> | undefined;
let nextTimer: ReturnType<typeof setTimeout> | undefined;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let shuffleBag: string[] = [];

// ---- Stats: time heard per mix (Stats › Ambience Listened), sent per stretch and every few minutes while it plays ----
const REPORT_EVERY_MS = 5 * 60 * 1000;
let heard: { mix: string; since: number } | null = null;

function report(beacon = false) {
  if (!heard) return;
  const seconds = (performance.now() - heard.since) / 1000;
  heard.since = performance.now();
  const cfg = useConfig.getState().config;
  if (seconds < 5 || !cfg || cfg.browser_download_mode) return; // no library, no stats
  sendReport("/stats/ambience", { seconds: Math.round(seconds), mix: heard.mix }, beacon);
}

/** The audible mix changed (or went silent): close the old stretch, open the new one. */
function heardNow(mix: string | null) {
  if ((heard?.mix ?? null) === mix) return;
  report();
  heard = mix ? { mix, since: performance.now() } : null;
}
let seq = 0;

/** Make what plays match what should: the current mix, or silence. */
async function apply(fade: number) {
  const prefs = useAmbientPrefs.getState(), st = useAmbient.getState();
  const want = prefs.on && !music && !call && !st.idled && !st.held ? st.current : null;
  if ((voice?.mix.id ?? null) === want) return;
  const my = ++seq;
  clearTimeout(nextTimer);
  if (!want) {
    // The output stays open while silent: in Firefox, closing and reopening it froze the whole browser for seconds.
    voice?.stop(music ? OUT_FOR_MUSIC : fade);
    voice = null;
    soundStops("background");
    heardNow(null);
    useAmbient.setState({ playing: null, waiting: "" });
    return;
  }
  const { ctx } = audio();
  setVolume(prefs.volume);
  if (ctx.state !== "running") {
    // Without a click on the page yet, resume() never settles: give it a moment, then wait for the click.
    await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
    if ((ctx.state as AudioContextState) !== "running") return void useAmbient.setState({ waiting: "click" }); // TS narrowed it before the await
  }
  useAmbient.setState({ waiting: "loading" });
  const mix = mixById(want)!;
  const next = await startVoice(mix, fade).catch(() => null);
  if (my !== seq) return void next?.stop(0.2); // something changed while it loaded
  voice?.stop(fade);
  voice = next;
  keepOnly([mix, mixById(st.current)]);
  useAmbient.setState({ playing: next ? want : null, waiting: "" });
  heardNow(next ? want : null);
  (next ? soundStarts : soundStops)("background");
  scheduleNext();
  armIdle();
}

function scheduleNext() {
  clearTimeout(nextTimer);
  const { order, every } = useAmbientPrefs.getState();
  if (order === "one" || !voice) return;
  nextTimer = setTimeout(() => {
    const cur = useAmbient.getState().current;
    let id: string;
    if (order === "turn") id = MIXES[(MIXES.findIndex((m) => m.id === cur) + 1) % MIXES.length]!.id;
    else {
      if (!shuffleBag.length) shuffleBag = MIXES.map((m) => m.id).filter((m) => m !== cur).sort(() => Math.random() - 0.5);
      id = shuffleBag.pop()!;
    }
    useAmbient.setState({ current: id });
    void apply(NEXT_FADE);
  }, every * 1000);
}

function armIdle() {
  clearTimeout(idleTimer);
  const limit = useAmbientPrefs.getState().idle;
  if (!limit || !voice) return;
  idleTimer = setTimeout(() => {
    useAmbient.setState({ idled: true });
    void apply(IDLE_FADE);
  }, limit * 1000);
}

function setMusic(on: boolean) {
  clearTimeout(backTimer);
  if (on) {
    music = true;
    void apply(OUT_FOR_MUSIC);
  } else if (music) {
    backTimer = setTimeout(() => {
      music = false;
      call = soundAway(); // the music was paused by a call: this does not come in its place
      useAmbient.setState({ idled: useIdleStop.getState().stopped }); // the music stopped by itself, nobody is there
      void apply(BACK_FADE);
    }, BACK_AFTER_MS);
  }
}

// ---- Actions (Settings › Ambience) ----

/** Play this mix (from a card); pressing the playing one holds the sound until the next pick. */
export function pickMix(id: string) {
  const st = useAmbient.getState();
  if (st.playing === id) {
    useAmbient.setState({ held: true });
    return void apply(PICK_FADE);
  }
  call = false;
  setAmbientPrefs({ on: true, mix: id });
  shuffleBag = [];
  useAmbient.setState({ current: id, held: false, idled: false });
  void apply(PICK_FADE);
}

/** Hold the sound (the logo's pause, app/NowPlayingLogo.tsx) or let it play again where it would. */
export function holdAmbient(on: boolean) {
  call = false;
  useAmbient.setState({ held: on });
  void apply(PICK_FADE);
}

export function setAmbientOn(on: boolean) {
  call = false;
  setAmbientPrefs({ on });
  useAmbient.setState({ held: false, idled: false, current: useAmbientPrefs.getState().mix });
  void apply(PICK_FADE);
}

// Dev server only: when this file is swapped in place, stop the mix it started (the new copy cannot see it).
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    [backTimer, nextTimer, idleTimer].forEach(clearTimeout);
    voice?.stop(0.2);
  });

const isMusic = () => usePlayer.getState().playing || othersSound();
const forCall = (on: boolean) => { call = on; void apply(on ? 0.1 : BACK_FADE); };

let started = false;
/** Start following the music, the settings and the input. Called once from the app shell. */
export function startAmbient() {
  if (started) return;
  started = true;
  startIdle();
  music = isMusic();
  usePlayer.subscribe((s, p) => s.playing !== p.playing && setMusic(isMusic()));
  useSounds.subscribe((s, p) => othersSound(s) !== othersSound(p) && setMusic(isMusic()));
  addSound("background", { giveWay: () => {}, call: { pause: () => forCall(true), resume: () => forCall(false) } });
  useAmbientPrefs.subscribe((s, p) => {
    if (s.volume !== p.volume && voice) setVolume(s.volume);
    if (s.order !== p.order || s.every !== p.every) scheduleNext();
    if (s.idle !== p.idle) armIdle();
  });
  onInput(() => voice && armIdle());
  const click = () => useAmbient.getState().waiting === "click" && void apply(PICK_FADE);
  window.addEventListener("pointerdown", click, true);
  window.addEventListener("keydown", click, true);
  setInterval(() => report(), REPORT_EVERY_MS);
  window.addEventListener("pagehide", () => report(true));
  // Browsers allow sound only after a click or key on the page: try now, and again on the first input.
  void apply(BACK_FADE);
}
