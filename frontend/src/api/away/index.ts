// Server away: a page at another address shows the remembered lists and lets changes wait until it answers again.
import { applyChanges, type LibraryChanges, type LibraryList } from "../libraryChanges";
import { REMOTE_PAGE } from "@/app/appBuild";
import { apiUrl, authHeaders, serverLink } from "../server";
import { pickAddress, useAddresses } from "../addresses";
import type { AppConfig } from "../config";
import { enqueue, recall, remember } from "./store";
import { sendAndWait, sendWaiting } from "./send";
import { back, relayOnline, sendNow, stopRetry, useAway, watchWaiting } from "./waiting";
import { noteConfig, ownLibrary, who } from "./who";
import { AWAY_DETAIL, changeOf, pendingCount, writeAway, type Change } from "./writes";

export { SERVER_BACK_EVENT, takeWhole, useAway } from "./waiting";
/** Rows that cannot play now: the server is away, or (opening from memory) has not answered within 0.8 s. */
export const useUnreachable = () => useAway((s) => s.away || s.slow);
// Lists worth having while away (JSON reads); audio, covers and live streams are not.
const KEEP = /^\/(config|library(\/\d+|\/sizes)?|playlists(\/[^/]+)?|pins|fx-presets|facets(\/.*)?|stats|shares|suggestions|auth\/me)(\?.*)?$/;
const DOWN = new Set([502, 504, 530]); // a proxy or tunnel saying the server behind it is gone

const answer = (v: { text: string }) => new Response(v.text, { status: 200, headers: { "content-type": "application/json", "x-ametone-away": "1" } });

let probe: ReturnType<typeof setInterval> | undefined;

/** The desktop app on another server's library: its backend answers from stored copies while that server is away
 *  (X-Ametone-Offline). Only the library's paths (backend remote.PROXIED) are handled here. */
let relay = false;
const RELAYED = /^\/(library|covers\/|playlists|facets|pins|suggestions|save\/peek|fx-presets|stats|cache-plan|playback|shares)/;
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

async function goAway() {
  if (useAway.getState().away) return;
  const lib = await recall("/library");
  useAway.setState({ away: true, since: lib?.at ?? null, pending: await pendingCount(), stuck: 0 });
  stopRetry();
  clearInterval(probe);
  probe = setInterval(() => void check(), 10000);
}

/** Is the server back? Then send what waited and tell the page to load everything again. */
async function check() {
  const ok = relay
    ? await relayOnline()
    : await pickAddress(true).then(askConfig).catch(() => false);
  if (!ok) return;
  if ((await sendWaiting()) === "away") return; // stopped answering mid-way: the rest wait for the next check
  clearInterval(probe);
  fresh = true;
  useAway.setState({ away: false });
  await back();
  void sendNow(); // what it could not take just now
}

/** A request got no answer: "moved" when another address of the server answers and is used now, "there" when the server
 *  answers and only that request was slow or cut off, "gone" when nothing answers. */
async function ask(): Promise<"moved" | "there" | "gone"> {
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
const noteAndSend = (r: Response) => void note(r).then((ok) => { if (ok) void sendNow(); });

// Opening from memory: a known server's remembered lists show at once while one check asks it; no answer within 3 s is
// away. A server never seen is asked first, for at most 3 s.
let fresh = false; // the server has answered since this page started
/** Do answers come from the server itself now, not from what this device remembers? */
export const answersLive = () => !useAway.getState().away && (!REMOTE_PAGE || fresh);
let freshUntaken = false; // that answer came after opening from memory, and the lists have not reloaded for it yet
let checking: Promise<boolean> | null = null;
/** Fired when the server answers after the app opened from memory: lists and the config load again in place. */
export const SERVER_FRESH_EVENT = "ametone:server-fresh";
const START_WAIT = 3000;
if (typeof window !== "undefined") watchWaiting(() => (REMOTE_PAGE ? fresh : relay));
let seenOnce: Promise<boolean> | null = null;
/** This server answered on this device before (its config is remembered): asked once per start. */
const seenBefore = () => (seenOnce ??= recall("/config").then(Boolean, () => false));

function startCheck(): Promise<boolean> {
  if (!checking) {
    const slow = setTimeout(() => useAway.setState({ slow: true }), 800);
    // The address in use only: trying the others has its own waits; the away checks try them afterwards.
    checking = fetch(apiUrl("/config"), { headers: authHeaders(), signal: AbortSignal.timeout(START_WAIT) })
      .then(async (r) => {
        if (r.ok) await note(r);
        return r.ok || !DOWN.has(r.status);
      }, () => false)
      .then(async (ok) => {
        clearTimeout(slow);
        useAway.setState({ slow: false });
        if (ok) {
          fresh = true;
          // What waits goes first, or the lists would load without it; a long queue goes on behind them.
          if (await pendingCount()) await Promise.race([sendNow(), new Promise((r) => setTimeout(r, 4000))]);
          freshUntaken = true;
          window.dispatchEvent(new Event(SERVER_FRESH_EVENT));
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

/** Race a first request against the start's time limit (a server never seen before). */
const limited = (real: () => Promise<Response>) => Promise.race([
  real(),
  new Promise<never>((_, no) => setTimeout(() => no(new DOMException("The server did not answer in time", "TimeoutError")), START_WAIT)),
]);

/** The banner's Retry. */
export const retryServer = () => check();

/** Where an answer is remembered: the library list whole, whatever `since` asked. */
const memoryPath = (path: string) => (/^\/library\?since=/.test(path) ? "/library" : path);

/** Remember a GET's answer; a library changes answer is applied to the remembered whole list. */
async function keep(path: string, text: string) {
  if (memoryPath(path) !== path) {
    const part = JSON.parse(text) as LibraryChanges<{ id: number }>;
    const had = await recall("/library");
    const full = applyChanges(had ? (JSON.parse(had.text) as LibraryList<{ id: number }>) : undefined, part);
    if (!part.removed || had) await remember("/library", JSON.stringify(full));
    return;
  }
  await remember(path, text);
}

/** fetch() to the server for a page on another address: remembers lists, and answers from them while away. */
export async function remoteFetch(method: string, path: string, init: RequestInit, real: () => Promise<Response>): Promise<Response> {
  if (!REMOTE_PAGE && !(relay && RELAYED.test(path))) return real(); // /config too: setRelay notes it
  const m = method.toUpperCase();
  const body = typeof init.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
  if (REMOTE_PAGE && !fresh && !useAway.getState().away) {
    if (await seenBefore()) {
      const seen = m === "GET" && KEEP.test(path) ? await recall(memoryPath(path)) : undefined;
      if (seen) {
        void startCheck();
        return answer(seen);
      }
      await startCheck(); // a list not remembered: wait for the one check
    } else if (/^\/config(\?|$)/.test(path)) {
      const r = await limited(real);
      if (r.ok) {
        fresh = true;
        void r.clone().text().then((t) => remember(path, t));
        noteAndSend(r);
      }
      return r;
    }
  }
  if (useAway.getState().away) {
    if (m === "GET") {
      const v = KEEP.test(path) ? await recall(memoryPath(path)) : undefined;
      if (v) return answer(v);
      if (/^\/library\/\d+$/.test(path)) {
        // A track never opened before: its row in the remembered list will do.
        const lib = await recall("/library");
        const it = lib && (JSON.parse(lib.text) as { items: { id: number }[] }).items.find((x) => `/library/${x.id}` === path);
        if (it) return answer({ text: JSON.stringify({ ...it, effects: {} }) });
      }
      if (relay) return real(); // the desktop backend may have it stored
      return new Response(JSON.stringify({ detail: AWAY_DETAIL }), { status: 503, headers: { "content-type": "application/json" } });
    }
    const r = await writeAway(m, path, body);
    useAway.setState({ pending: await pendingCount() });
    return r;
  }
  if (m !== "GET" && (body as { thumbnail_base64?: unknown } | undefined)?.thumbnail_base64 === undefined) {
    const w = await who();
    const c = w?.packs ? await changeOf(m, path, body, !!w.all) : null;
    if (c && (await enqueue(w!.key, c.op).then(() => true, () => false))) return press(c);
  }
  try {
    const r = await real();
    if (m === "GET" && r.ok && /^\/config(\?|$)/.test(path)) noteAndSend(r); // after a sign-in, say
    if (relay && r.headers.get("x-ametone-offline") === "1" && (await recall("/config"))) {
      await goAway();
      return remoteFetch(method, path, init, real);
    }
    if (m === "GET" && r.ok && KEEP.test(path) && (r.headers.get("content-type") ?? "").includes("json")) void r.clone().text().then((t) => keep(path, t));
    if (DOWN.has(r.status) && (await recall("/config"))) {
      const server = await ask();
      if (server === "there") return (await remembered(m, path)) ?? r;
      if (server === "gone") await goAway();
      return remoteFetch(method, path, init, real);
    }
    return r;
  } catch (e) {
    const gone = e instanceof TypeError || (e instanceof DOMException && e.name === "TimeoutError");
    // Away only after this server was seen once (its lists are here); a first connection fails as an error.
    if (!gone || !(await recall("/config"))) throw e;
    const server = await ask();
    if (server === "there") {
      const had = await remembered(m, path);
      if (had) return had;
      throw e;
    }
    if (server === "gone") await goAway();
    return remoteFetch(method, path, init, real);
  }
}

/** A list as it was last seen, when the server is there and only this request failed. */
async function remembered(m: string, path: string) {
  const v = m === "GET" && KEEP.test(path) ? await recall(memoryPath(path)) : undefined;
  return v && answer(v);
}

/** A change made while the server is there: kept on the device first, then sent. Its answer is the server's; when the
 *  server does not answer it waits with the others, and the page goes on from the remembered lists. */
async function press(c: Change): Promise<Response> {
  let a = await sendAndWait(c.op.id!);
  const server = a ? "there" : await ask();
  if (server === "moved") a = await sendAndWait(c.op.id!);
  if (!a && server === "there") a = "kept";
  if (!a) {
    await goAway();
    useAway.setState({ pending: await pendingCount() });
    return c.apply();
  }
  if (a === "kept") {
    void sendNow(); // again by itself, in a moment
    return c.apply();
  }
  if (a.status === 200) return c.apply(a.answer);
  return new Response(JSON.stringify({ detail: a.detail ?? "The server could not make this change." }), { status: a.status, headers: { "content-type": "application/json" } });
}
