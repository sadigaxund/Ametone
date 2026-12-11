// Server away (docs/plan.md 9b, was state G): a page on another address (the Android app, the web client) remembers
// the server's lists while it answers. When it stops answering, the app keeps working from them: kept tracks play
// (the service worker answers their audio), the rest are greyed, and changes wait (writes.ts) until it answers again.
import { applyChanges, type LibraryChanges, type LibraryList } from "../libraryChanges";
import { create } from "zustand";
import { REMOTE_PAGE } from "@/app/appBuild";
import { apiUrl, authHeaders } from "../server";
import { pickAddress } from "../addresses";
import { recall, remember } from "./store";
import { AWAY_DETAIL, flushAway, pendingCount, writeAway } from "./writes";

export const useAway = create<{ away: boolean; since: string | null; pending: number; slow: boolean }>(() => ({ away: false, since: null, pending: 0, slow: false }));
/** Rows that cannot play now: the server is away, or (opening from memory) has not answered within 0.8 s. */
export const useUnreachable = () => useAway((s) => s.away || s.slow);
/** Fired once the server answers again and the waiting changes were sent; `detail` lists what it did not take. */
export const SERVER_BACK_EVENT = "ametone:server-back";

// Lists worth having while away (JSON reads); audio, covers and live streams are not.
const KEEP = /^\/(config|library(\/\d+|\/sizes)?|playlists(\/[^/]+)?|pins|fx-presets|facets(\/.*)?|stats|shares|suggestions|auth\/me)(\?.*)?$/;
const DOWN = new Set([502, 504, 530]); // a proxy or tunnel saying the server behind it is gone

const answer = (v: { text: string }) => new Response(v.text, { status: 200, headers: { "content-type": "application/json", "x-ametone-away": "1" } });

let probe: ReturnType<typeof setInterval> | undefined;

/**
 * The desktop app on another server's library (docs/plan.md 9b, 2026-12-08): its own backend passes the library on
 * and answers from stored copies while the server is away (header X-Ametone-Offline). The page treats that like an
 * app page losing its server: the banner, greyed rows, changes waiting. Its own routes (settings, storage) never go
 * away, so only the library's paths (backend remote.PROXIED) are handled here.
 */
let relay = false;
const RELAYED = /^\/(library|covers\/|playlists|facets|pins|suggestions|save\/peek|fx-presets|stats|cache-plan|playback|shares)/;
export function setRelay(on: boolean, online?: boolean) {
  relay = on;
  if (!on) return;
  if (online === false) void goAway();
  else if (online && useAway.getState().away) void check();
}

async function goAway() {
  if (useAway.getState().away) return;
  const lib = await recall("/library");
  useAway.setState({ away: true, since: lib?.at ?? null, pending: await pendingCount() });
  clearInterval(probe);
  probe = setInterval(() => void check(), 10000);
}

/** Is the server back? Then send what waited and tell the page to load everything again. */
async function check() {
  const ok = relay
    ? await fetch(apiUrl("/remote/probe"), { method: "POST", signal: AbortSignal.timeout(15000) }).then((r) => r.json() as Promise<{ online?: boolean }>).then((st) => !!st.online).catch(() => false)
    : await pickAddress(true).then(() => fetch(apiUrl("/config"), { headers: authHeaders(), signal: AbortSignal.timeout(4000) })).then((r) => r.ok).catch(() => false);
  if (!ok) return;
  const send = (method: string, path: string, body?: unknown) =>
    fetch(apiUrl(path), { method, headers: { ...authHeaders(), ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const notes = await flushAway(send);
  if (notes === null) return; // stopped answering mid-way: the rest wait for the next check
  clearInterval(probe);
  fresh = true;
  useAway.setState({ away: false, pending: 0 });
  window.dispatchEvent(new CustomEvent(SERVER_BACK_EVENT, { detail: notes }));
}

// Opening from memory (owner 2026-12-11, docs/plan.md 34): a server seen before is not waited for. Its remembered lists
// answer at once while one check asks the server; when it answers, the lists load afresh in place, and when it does
// not within 3 s, the app is away (the banner). A server never seen before is asked as before, for at most 3 s.
let fresh = false; // the server has answered since this page started
let freshUntaken = false; // that answer came after opening from memory, and the lists have not reloaded for it yet
let checking: Promise<boolean> | null = null;
/** Fired when the server answers after the app opened from memory: lists and the config load again in place. */
export const SERVER_FRESH_EVENT = "ametone:server-fresh";
const START_WAIT = 3000;
let seenOnce: Promise<boolean> | null = null;
/** This server answered on this device before (its config is remembered): asked once per start. */
const seenBefore = () => (seenOnce ??= recall("/config").then(Boolean, () => false));

function startCheck(): Promise<boolean> {
  if (!checking) {
    const slow = setTimeout(() => useAway.setState({ slow: true }), 800);
    // The address in use only: trying the others has its own waits; the away checks try them afterwards.
    checking = fetch(apiUrl("/config"), { headers: authHeaders(), signal: AbortSignal.timeout(START_WAIT) })
      .then((r) => r.ok || !DOWN.has(r.status), () => false)
      .then(async (ok) => {
        clearTimeout(slow);
        useAway.setState({ slow: false });
        if (ok) {
          fresh = true;
          freshUntaken = true;
          window.dispatchEvent(new Event(SERVER_FRESH_EVENT));
        } else await goAway();
        return ok;
      });
  }
  return checking;
}

/**
 * True once after the server answered for a start from memory: the lists then reload. Kept until taken, because the
 * answer can come before the page has mounted its listener (2026-12-12 on Waydroid: the list never reloaded).
 */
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

/** Try the server again now (the banner's Retry). */
export const retryServer = () => void check();

/** Where an answer is remembered: the library list whole, whatever `since` asked (docs/plan.md 36). */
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
  if (!REMOTE_PAGE && relay && /^\/config(\?|$)/.test(path)) {
    // The desktop backend's own answer, always fresh; remembered only so "seen before" holds.
    const r = await real();
    if (r.ok) void r.clone().text().then((t) => remember(path, t));
    return r;
  }
  if (!REMOTE_PAGE && !(relay && RELAYED.test(path))) return real();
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
  try {
    const r = await real();
    if (relay && r.headers.get("x-ametone-offline") === "1" && (await recall("/config"))) {
      await goAway();
      return remoteFetch(method, path, init, real);
    }
    if (m === "GET" && r.ok && KEEP.test(path) && (r.headers.get("content-type") ?? "").includes("json")) void r.clone().text().then((t) => keep(path, t));
    if (DOWN.has(r.status) && (await recall("/config"))) {
      if (await pickAddress(true)) return remoteFetch(method, path, init, real); // another address answers
      await goAway();
      return remoteFetch(method, path, init, real);
    }
    return r;
  } catch (e) {
    const gone = e instanceof TypeError || (e instanceof DOMException && e.name === "TimeoutError");
    // Away only after this server was seen once (its lists are here); a first connection fails as before.
    if (!gone || !(await recall("/config"))) throw e;
    if (await pickAddress(true)) return remoteFetch(method, path, init, real); // another address answers
    await goAway();
    return remoteFetch(method, path, init, real);
  }
}
