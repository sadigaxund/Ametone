// The offline engine: what belongs on this device comes, what is confirmed gone goes. What it knows is in `state.ts`.
import { getCachePlan, getConfig, getLibrarySizes, listLibrary, audioUrl, type LibraryItem } from "@/api";
import { answersLive, useAway } from "@/api/away";
import { queryClient } from "@/app/queryClient";
import { retrying } from "@/app/retry";
import { playDoneSound } from "@/features/ambient/done";
import { trackKey } from "@/features/library/filter";
import { usePlayer } from "@/stores/playerStore";
import { aheadKey } from "./ahead";
import { keepAnalysis, reconcileAnalyses } from "./analysisStore";
import { backgroundBatch, stopBatch } from "./background";
import { dropUnwanted } from "./drop";
import { readKeptPlaylists } from "./gone";
import { networkAllows, trackPart } from "./here";
import { filesHere } from "./keep";
import { otherQuality } from "./names";
import { loadPictures, reconcilePictures } from "./pictureStore";
import { useOfflinePrefs } from "./prefs";
import { facts, plan, replan, soon } from "./state";
import { listStored, removeStored, useOffline } from "./store";
import type { FromWorker, Job, ToWorker } from "./worker";

/** After a track starts, downloads wait this long so the player fills its buffer first. */
const PLAYBACK_GRACE_MS = 15000;

let worker: Worker | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;
let again = false;
let round = false; // the 10-minute round asks for sizes again
/** Copies being fetched again in a newer version of a track already stored (no drop sound when they arrive). */
const refreshes = new Set<string>();
const retry = retrying(() => void sync());
const pictures = retrying(() => void sync());

const send = (m: ToWorker) => worker?.postMessage(m);

/** Start the offline engine. Downloads run only while the app is open and give way to playback. */
export function startOffline() {
  if (worker || !useOffline.getState().supported) return;
  void loadPictures().then(soon);
  void listStored().then((files) => { facts.stored = files; soon(); }, () => {});
  void navigator.storage.persist?.().catch(() => false);
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<FromWorker>) => onWorker(e.data);

  let release: ReturnType<typeof setTimeout> | null = null;
  // Hold only while a track is starting to play: a paused, restored track can stay "loading" in Firefox (no
  // canplay without playback) and must not stop downloads.
  const starting = (s: { loading: boolean; playing: boolean }) => s.loading && s.playing;
  usePlayer.subscribe((s, prev) => {
    if (starting(s) === starting(prev) && s.track?.id === prev.track?.id) return;
    if (release) clearTimeout(release);
    if (starting(s)) send({ type: "hold", on: true });
    else release = setTimeout(() => send({ type: "hold", on: false }), PLAYBACK_GRACE_MS);
  });
  // The marks follow a press, the network and the server at once, from what this device knows; the server is asked after.
  useOfflinePrefs.subscribe(() => { replan(); scheduleSync(300); });
  useAway.subscribe((a, was) => {
    if (a.away === was.away) return;
    facts.server = !a.away;
    replan();
    if (!a.away) scheduleSync(0);
  });
  // The play-ahead copies follow the player (ahead.ts).
  let aheadAt = aheadKey();
  usePlayer.subscribe(() => {
    const k = aheadKey();
    if (k === aheadAt) return;
    aheadAt = k;
    scheduleSync(1500);
  });
  queryClient.getQueryCache().subscribe((ev) => {
    if (ev.type !== "updated" || ev.action.type !== "success" || !["library", "playlists"].includes(ev.query.queryKey[0] as string)) return;
    soon();
    scheduleSync(3000);
  });
  window.addEventListener("online", () => scheduleSync(1000));
  // A Background Fetch batch was stored (or gave up): pick up what is on disk now.
  navigator.serviceWorker?.addEventListener("message", (e: MessageEvent<{ type?: string }>) => {
    if (e.data?.type === "offline-bg") scheduleSync(0);
  });
  (navigator as unknown as { connection?: EventTarget }).connection?.addEventListener?.("change", () => { replan(); scheduleSync(1000); });
  setInterval(() => { round = true; scheduleSync(0); }, 10 * 60 * 1000);
  scheduleSync(0);
}

/** Stop for good on this page (Change Server: the copies go, and the page starts over). */
export function stopOffline() {
  worker?.terminate(); // it may hold a file open
  worker = null;
  if (timer) clearTimeout(timer);
  void stopBatch();
}

export function scheduleSync(delay: number) {
  if (!worker) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void sync(), delay);
}

async function sync() {
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    facts.stored = await listStored();
    soon();
    const there = await ask();
    if (facts.server !== there && !useAway.getState().away) { facts.server = there; replan(); }
    if (there) retry.ok();
    else retry.miss();
  } catch {
    // No server, or no storage: what is stored stays, and it is asked again by the schedule.
    facts.server = false;
    replan();
    retry.miss();
  } finally {
    running = false;
    useOffline.getState().patch({ known: true });
    if (again) {
      again = false;
      scheduleSync(0);
    }
  }
}

/** One round with the server. False when something of it got no answer: nothing is deleted then. */
async function ask(): Promise<boolean> {
  const config = await getConfig();
  // Only a library this page may use: not while the server waits for setup or sign-in, nor without a library, nor when the
  // music is on this device already.
  const lib = config.library?.mode;
  if (!lib || lib === "none" || config.auth?.setup || (config.auth?.enabled && !config.auth.user) || filesHere(lib)) return true;
  facts.compact = !!config.compact;
  // The library the page holds (kept up to date in place, VIS-25); only without one is it asked for.
  const items = (facts.items = (queryClient.getQueryData<{ items: LibraryItem[] }>(["library"]) ?? (await listLibrary())).items);
  soon();
  let there = true;
  // Sizes are asked again when they and the tracks do not agree, or at the 10-minute round.
  if (round || !sizesAgree(items)) await getLibrarySizes().then((s) => { facts.served = s; round = false; }, () => (there = false));
  const prefs = useOfflinePrefs.getState();
  const lists = await readKeptPlaylists(prefs.kept, config.server_id ?? "");
  Object.assign(facts.playlists, lists.playlists);
  there &&= lists.there;
  let agree = there && sizesAgree(items);
  // The server's order in this page's ids, which can come from an older list.
  if (prefs.autoCopies && prefs.budgetGb > 0) {
    const wants = await getCachePlan(prefs.budgetGb).then((p) => p.tracks, () => null);
    if (!wants) there = false;
    else {
      const idOf = new Map(items.map((it) => [trackKey(it), it.id])), ids = new Set(idOf.values());
      facts.autoOrder = wants.flatMap((t) => {
        const id = t.track_id ? idOf.get(t.track_id) : ids.has(t.id) ? t.id : undefined;
        if (id === undefined || id !== t.id) agree = false;
        return id ?? [];
      });
    }
  }
  if (there && answersLive()) facts.server = true;
  const now = replan();
  if (!there || !answersLive()) return false;
  if (facts.served) useOffline.getState().patch({ sizes: facts.served.sizes });
  noteRefreshes(now);
  await dropUnwanted(now, facts.stored, items, lists.sure && agree);
  facts.stored = await listStored();
  await download(replan());
  const whole = items.filter((it) => useOffline.getState().here.has(it.id) && !now.local.has(it.id) && !now.entries.some((e) => e.origin === "ahead" && e.item.id === it.id));
  void reconcileAnalyses(whole);
  void reconcilePictures(whole).then((ok) => { soon(); if (ok) pictures.ok(); else pictures.miss(); });
  return true;
}

/** Do the server's sizes and this page's tracks speak of the same library? */
function sizesAgree(items: LibraryItem[]): boolean {
  if (!facts.served) return false;
  const { sizes } = facts.served, ids = new Set(items.map((t) => String(t.id)));
  return items.every((t) => t.id <= 0 || t.unresolved || t.missing || !t.rel_path || sizes[String(t.id)] !== undefined) && Object.keys(sizes).every((id) => ids.has(id));
}

/** A copy of another version of a track is replaced quietly. */
function noteRefreshes(now: typeof plan) {
  const had = new Set(facts.stored.filter((f) => f.complete).map((f) => trackPart(f.base)));
  for (const e of now?.entries ?? []) if (had.has(trackPart(e.base)) && !facts.stored.some((f) => f.base === e.base)) refreshes.add(e.base);
}

async function download(now: NonNullable<typeof plan>) {
  const have = new Map(facts.stored.map((f) => [f.base, f]));
  const todo = now.entries
    .filter((e) => !have.get(e.base)?.complete && !e.item.missing)
    .map((e) => ({ size: e.size, started: (have.get(e.base)?.have ?? 0) > 0, job: { base: e.base, quality: e.quality, url: audioUrl(e.item) + (e.quality === "compact" ? "&q=compact" : "") } as Job }));
  const allowed = networkAllows();
  // A big batch of new downloads goes to the browser (Background Fetch); the worker does the rest.
  const viaBrowser = allowed ? await backgroundBatch(todo.filter((t) => !t.started)) : new Set<string>();
  const jobs = todo.map((t) => t.job).filter((j) => !viaBrowser.has(new URL(j.url, location.origin).href));
  send({ type: "queue", jobs: allowed ? jobs : [] });
  if (viaBrowser.size) scheduleSync(30_000); // watch the browser's batch: a stalled one comes back to the worker
}

function onWorker(m: FromWorker) {
  const entry = plan?.entries.find((e) => e.base === ("base" in m ? m.base : ""));
  if (!entry || m.type === "idle") return;
  if (m.type === "error") {
    if (!facts.failed.has(m.base)) { facts.failed.add(m.base); soon(); }
    return;
  }
  const had = facts.failed.delete(m.base);
  const file = { base: m.base, quality: entry.quality, have: m.type === "done" ? m.size : m.have, complete: m.type === "done" };
  facts.stored = [...facts.stored.filter((f) => f.base !== m.base), file];
  if (m.type === "progress") {
    if (had) return soon();
    if (entry.origin === "ahead") return;
    const s = useOffline.getState();
    s.patch({ byTrack: { ...s.byTrack, [entry.item.id]: { state: "downloading", origin: entry.origin, progress: Math.min(1, m.have / (m.size || entry.size || Infinity)) } } });
    return;
  }
  void removeStored(otherQuality(entry.base)).catch(() => {}); // the copy kept through a quality change
  facts.stored = facts.stored.filter((f) => f.base !== otherQuality(entry.base));
  replan();
  if (entry.origin === "ahead") return;
  void keepAnalysis(entry.item);
  scheduleSync(5000); // its picture, once the downloads pause
  // A track you asked to keep has arrived: the download-finished sound. Automatic copies and new versions of tracks already
  // here are silent.
  if (entry.origin === "kept" && !refreshes.delete(entry.base)) void playDoneSound();
}

// Starts timers and listeners once per page: a hot update would add a second set, so reload instead (dev only).
if (import.meta.hot) import.meta.hot.dispose(() => location.reload());
