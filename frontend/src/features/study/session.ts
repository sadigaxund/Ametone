// Study's timer: rounds of focus with breaks between them. It counts by the clock (`endsAt`), so a page that slept is right
// again at its next tick. A page loaded again finds its session paused where it was.
import { create } from "zustand";
import { soundAway } from "@/app/sounds";
import { audio, buffer } from "@/features/ambient/voice";
import { addRound, addTime } from "./log";
import { useStudyPrefs } from "./prefs";

export interface Session {
  phase: "focus" | "break";
  /** The round now, or the one before this break; from 0. */
  round: number;
  /** Milliseconds of this focus or break. */
  length: number;
  /** When it ends; null while paused. */
  endsAt: number | null;
  /** What was left when it was paused. */
  left: number;
}

const KEY = "ametone.study.session";
const MIN = 60_000;

function read(): Session | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null") as (Session & { at: number }) | null;
    if (!v || !(v.length > 0) || !(v.round >= 0)) return null;
    const { at, ...s } = v;
    const left = s.endsAt ? s.endsAt - at : s.left;
    return left > 0 ? { ...s, endsAt: null, left } : null;
  } catch {
    return null;
  }
}

/** `full`: the big view is open. `now`: the clock the screen shows. */
export const useStudy = create<{ s: Session | null; now: number; full: boolean }>(() => ({ s: read(), now: Date.now(), full: false }));

let logged = 0; // focus time is in the log up to here
let worker: Worker | null = null;

function keep() {
  const { s } = useStudy.getState();
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify({ ...s, at: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch {
    /* a reload then ends the session */
  }
}

function set(s: Session | null) {
  useStudy.setState({ s, now: Date.now(), ...(s ? {} : { full: false }) });
  const run = !!s?.endsAt;
  if (run && !worker) {
    worker = new Worker(new URL("./clock.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = tick;
  } else if (!run && worker) {
    worker.terminate();
    worker = null;
  }
  keep();
}

const phase = (kind: Session["phase"], round: number, at: number): Session => {
  const p = useStudyPrefs.getState(), length = (kind === "focus" ? p.focus : p.rest) * MIN;
  return { phase: kind, round, length, endsAt: at + length, left: length };
};

/** How many rounds this session has: as set, never fewer than it already reached. */
export const roundsOf = (s: Session | null, set: number) => (s ? Math.max(set, s.round + 1) : set);
export const leftOf = (s: Session, now: number) => Math.min(s.length, Math.max(0, s.endsAt ? s.endsAt - now : s.left));

function log(s: Session, to: number) {
  if (s.phase === "focus" && to > logged) addTime(logged, to);
  logged = Math.max(logged, to);
}

/** What follows this focus or break, from `at` on; null after the last round. */
function after(s: Session, at: number): Session | null {
  if (s.phase === "break") return phase("focus", s.round + 1, at);
  return s.round + 1 >= useStudyPrefs.getState().rounds ? null : phase("break", s.round, at);
}

async function ring() {
  if (!useStudyPrefs.getState().bell || soundAway()) return;
  const { ctx } = audio();
  if (ctx.state !== "running") await ctx.resume().catch(() => {});
  const b = await buffer("bell").catch(() => null);
  if (!b) return;
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.connect(ctx.destination);
  src.start();
}

let ended = () => {};
/** Told when a session is over, by itself or by Stop. */
export const onSessionEnd = (fn: () => void) => void (ended = fn);

function tick() {
  let s = useStudy.getState().s;
  if (!s?.endsAt) return;
  const now = Date.now(), was = s;
  while (s?.endsAt && now >= s.endsAt) {
    const at: number = s.endsAt;
    log(s, at);
    if (s.phase === "focus") addRound(at);
    s = after(s, at);
  }
  if (s !== was) {
    set(s);
    void ring();
    if (!s) return ended();
  }
  log(s, now);
  if (Math.ceil(leftOf(s, now) / 1000) !== Math.ceil(leftOf(s, useStudy.getState().now) / 1000)) {
    useStudy.setState({ now });
    keep();
  }
}

export function startSession() {
  void buffer("bell").catch(() => {}); // there when the round ends
  logged = Date.now();
  set(phase("focus", 0, logged));
  useStudy.setState({ full: true });
}

export function pauseSession() {
  const { s } = useStudy.getState(), now = Date.now();
  if (!s?.endsAt) return;
  log(s, Math.min(now, s.endsAt));
  set({ ...s, endsAt: null, left: Math.max(1000, s.endsAt - now) });
}

export function resumeSession() {
  const { s } = useStudy.getState();
  if (!s || s.endsAt) return;
  logged = Date.now();
  set({ ...s, endsAt: logged + s.left });
}

/** On to the break, or out of it into the next round. */
export function skipPhase() {
  const { s } = useStudy.getState(), now = Date.now();
  if (!s) return;
  if (s.endsAt) log(s, Math.min(now, s.endsAt));
  logged = now;
  const next = after(s, now);
  if (next) set(next);
}

export function stopSession() {
  const { s } = useStudy.getState();
  if (!s) return;
  if (s.endsAt) log(s, Math.min(Date.now(), s.endsAt));
  set(null);
  ended();
}

export const setFull = (full: boolean) => useStudy.setState({ full });

window.addEventListener("pagehide", keep);
