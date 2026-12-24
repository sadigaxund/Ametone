// Whether the server answers: asked by one schedule, away only after a few missed tries, back by itself.
import { REMOTE_PAGE } from "@/app/appBuild";
import { AWAY_AFTER, retrying, serverAnswers, STEPS } from "@/app/retry";
import { pickAddress, useAddresses } from "../addresses";
import type { AppConfig } from "../config";
import { apiUrl, authHeaders, serverLink } from "../server";
import { sendWaiting } from "./send";
import { recall, remember } from "./store";
import { back, relayOnline, sendNow, stopRetry, useAway, watchWaiting } from "./waiting";
import { noteConfig, ownLibrary } from "./who";
import { pendingCount } from "./writes";

export const DOWN = new Set([502, 504, 530]); // a proxy or tunnel saying the server behind it is gone

/** The desktop app on another server's library: its backend answers from stored copies while that server is away
 *  (X-Ametone-Offline). Only the library's paths (backend remote.PROXIED) are handled here. */
let relay = false;
export const relayed = () => relay;
export const RELAYED = /^\/(library|covers\/|playlists|facets|pins|suggestions|save\/peek|fx-presets|stats|cache-plan|playback|shares)/;
export function setRelay(on: boolean, online?: boolean, config?: AppConfig) {
  relay = on;
  if (!REMOTE_PAGE) ownLibrary(!on);
  if (!on) return;
  if (config) {
    // The first /config of a start comes before this: remembered here (this server was seen), and what waits is sent.
    void remember("/config", JSON.stringify(config));
    void noteConfig(config).then((ok) => { if (ok && online) void sendNow(); });
  }
  if (online === false) void goAway();
  else if (online && useAway.getState().away) void check();
}

/** Asks the server again by the shared schedule, from the first request without an answer until it answers. */
const retry = retrying(() => void check());
let settling: { done: Promise<boolean>; end: (there: boolean) => void } | null = null;
let fromMemory = false; // a list was answered from this device meanwhile: it loads again once the server answers
let doubtUntil = 0;
/** A request got no answer, and it is not known yet whether the server is gone. */
export const inDoubt = () => settling !== null;
export const noteFromMemory = () => void (fromMemory = true);

/** Nothing answers: asked again a few times before the library counts as away. Resolves whether it answered. */
export function doubt(): Promise<boolean> {
  if (!settling) {
    let end!: (there: boolean) => void;
    const done = new Promise<boolean>((r) => { end = r; });
    settling = { done, end };
    retry.miss();
  }
  return settling.done;
}

function settled(there: boolean) {
  const s = settling;
  settling = null;
  doubtUntil = Date.now() + 3000;
  s?.end(there);
}

async function goAway() {
  if (!useAway.getState().away) {
    const lib = await recall("/library");
    useAway.setState({ away: true, since: lib?.at ?? null, pending: await pendingCount(), stuck: 0 });
    stopRetry();
  }
  settled(false);
  if (!retry.waiting) retry.miss();
}

let running: Promise<void> | null = null;
/** Does the server answer (again)? Then send what waited and tell the page to load everything again. */
export const check = () => (running ??= look().finally(() => (running = null)));
async function look() {
  const ok = relay
    ? await relayOnline()
    : await pickAddress(true).then(askConfig).catch(() => false);
  const { away } = useAway.getState();
  if (!ok) {
    if (retry.miss() >= AWAY_AFTER && !away) await goAway();
    return;
  }
  if (!away) {
    retry.ok();
    settled(true);
    serverAnswers();
    void sendNow();
    if (fromMemory) loadAgain();
    return;
  }
  if ((await sendWaiting()) === "away") return void retry.miss(); // stopped answering mid-way: the rest wait
  retry.ok();
  fresh = true;
  fromMemory = false;
  useAway.setState({ away: false });
  serverAnswers();
  await back();
  void sendNow(); // what it could not take just now
}

/** A request got no answer: "moved" when another address of the server answers and is used now, "there" when the server
 *  answers and only that request was slow or cut off, "gone" when nothing answers. */
export async function ask(): Promise<"moved" | "there" | "gone"> {
  if (settling) return "gone";
  if (relay) return (await relayOnline()) ? "there" : "gone";
  if (await pickAddress(true)) return "moved";
  const seen = REMOTE_PAGE ? useAddresses.getState().checks[serverLink().base]?.ok : undefined;
  return (seen ?? (await askConfig().catch(() => false))) ? "there" : "gone";
}

/** The server's /config, noting whose the waiting changes are. */
const askConfig = () =>
  fetch(apiUrl("/config"), { headers: authHeaders(), signal: AbortSignal.timeout(4000) }).then(async (r) => {
    if (r.ok) await note(r);
    return r.ok;
  });
const note = (r: Response) => r.clone().json().then((c) => noteConfig(c as AppConfig)).catch(() => false);
export const noteAndSend = (r: Response) => void note(r).then((ok) => { if (ok) void sendNow(); });

// Opening from memory: a known server's remembered lists show at once while one check asks it; no answer within 3 s is
// away. A server never seen is asked first, for at most 3 s.
let fresh = false; // the server has answered since this page started
export const answeredOnce = () => fresh;
export const noteAnswer = () => void (fresh = true);
/** Do answers come from the server itself now, not from what this device remembers? */
export const answersLive = () => !useAway.getState().away && !settling && Date.now() > doubtUntil && (!REMOTE_PAGE || fresh);
let freshUntaken = false; // that answer came after opening from memory, and the lists have not reloaded for it yet
let checking: Promise<boolean> | null = null;
/** Fired when the server answers after the app opened from memory: lists and the config load again in place. */
export const SERVER_FRESH_EVENT = "ametone:server-fresh";
export const START_WAIT = 3000;
function loadAgain() {
  fromMemory = false;
  freshUntaken = true;
  window.dispatchEvent(new Event(SERVER_FRESH_EVENT));
}
if (typeof window !== "undefined") watchWaiting(() => (REMOTE_PAGE ? fresh : relay));
let seenOnce: Promise<boolean> | null = null;
/** This server answered on this device before (its config is remembered): asked once per start. */
export const seenBefore = () => (seenOnce ??= recall("/config").then(Boolean, () => false));

/** The first answer of the server: a refused or cut connection is tried again within the same 3 s. */
async function firstAnswer(): Promise<boolean> {
  const end = Date.now() + START_WAIT;
  for (let i = 0; ; i++) {
    const left = end - Date.now();
    try {
      const r = await fetch(apiUrl("/config"), { headers: authHeaders(), signal: AbortSignal.timeout(Math.max(500, left)) });
      if (r.ok) await note(r);
      if (r.ok || !DOWN.has(r.status)) return true;
    } catch {
      /* tried again below */
    }
    const wait = Math.min(STEPS[i] ?? START_WAIT, end - Date.now());
    if (wait <= 0) return false;
    await new Promise((go) => setTimeout(go, wait));
  }
}

export function startCheck(): Promise<boolean> {
  if (!checking) {
    const slow = setTimeout(() => useAway.setState({ slow: true }), 800);
    // The address in use only: trying the others has its own waits; the away checks try them afterwards.
    checking = firstAnswer()
      .then(async (ok) => {
        clearTimeout(slow);
        useAway.setState({ slow: false });
        if (ok) {
          fresh = true;
          // What waits goes first, or the lists would load without it; a long queue goes on behind them.
          if (await pendingCount()) await Promise.race([sendNow(), new Promise((r) => setTimeout(r, 4000))]);
          loadAgain();
        } else await goAway();
        return ok;
      });
  }
  return checking;
}

/** True once after the server answered for a start from memory, so the lists reload. Kept until taken: the answer can come
 *  before the page listens. */
export function takeFresh(): boolean {
  const was = freshUntaken;
  freshUntaken = false;
  return was;
}
