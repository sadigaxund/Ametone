import { playDoneSound } from "@/features/ambient/done";
import { aheadIds, aheadKey, aheadReady } from "./ahead";
import { ApiError } from "@/api/client";
import { APP_BUILD } from "@/app/appBuild";
import { linkedFile } from "@/api/local/links";
import { audioUrl, getCachePlan, getConfig, getLibrarySizes, getPlaylist, listLibrary, type LibraryItem, type PlaylistDetail } from "@/api";
import { queryClient } from "@/app/queryClient";
import { usePlayer } from "@/stores/playerStore";
import { trackKey } from "@/features/library/filter";
import { keptKey, makePlan, type Plan } from "./plan";
import { useOfflinePrefs } from "./prefs";
import { filesOf, networkAllows, tracksHere } from "./here";
import { filesHere } from "./keep";
import { fileBase, otherQuality } from "./names";
import { backgroundBatch, stopBatch } from "./background";
import { keepAnalysis, reconcileAnalyses } from "./analysisStore";
import { reconcilePictures } from "./pictureStore";
import { listStored, removeStored, useOffline, type TrackStatus } from "./store";
import type { FromWorker, Job, ToWorker } from "./worker";

/** After a track starts, downloads wait this long so the player fills its buffer first. */
const PLAYBACK_GRACE_MS = 15000;

let worker: Worker | null = null;
let plan: Plan | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;
let again = false;
let shown = false; // this start has shown what is on the device
let lastSizes: { sizes: Record<string, number>; compact?: Record<string, number> } | null = null;
let round = false; // the 10-minute round asks for sizes again
/** Copies being fetched again in a newer version of a track already stored (no drop sound when they arrive). */
const refreshes = new Set<string>();

const send = (m: ToWorker) => worker?.postMessage(m);

/** Start the offline engine. Downloads run only while the app is open and give way to playback. */
export function startOffline() {
  if (worker || !useOffline.getState().supported) return;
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
  useOfflinePrefs.subscribe(() => scheduleSync(300));
  // The play-ahead copies follow the player (ahead.ts).
  let aheadAt = aheadKey();
  usePlayer.subscribe(() => {
    const k = aheadKey();
    if (k === aheadAt) return;
    aheadAt = k;
    scheduleSync(1500);
  });
  queryClient.getQueryCache().subscribe((ev) => {
    if (ev.type === "updated" && ev.action.type === "success" && ev.query.queryKey[0] === "library") scheduleSync(3000);
  });
  window.addEventListener("online", () => scheduleSync(1000));
  // A Background Fetch batch was stored (or gave up): pick up what is on disk now.
  navigator.serviceWorker?.addEventListener("message", (e: MessageEvent<{ type?: string }>) => {
    if (e.data?.type === "offline-bg") scheduleSync(0);
  });
  (navigator as unknown as { connection?: EventTarget }).connection?.addEventListener?.("change", () => scheduleSync(1000));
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
    const config = await getConfig();
    // Only a library this page may use: not while the server waits for setup or sign-in, nor without a library, nor when the
    // music is on this device already.
    const lib = config.library?.mode;
    if (!lib || lib === "none" || config.auth?.setup || (config.auth?.enabled && !config.auth.user) || filesHere(lib)) return;
    // The library the page holds (kept up to date in place, VIS-25); only without one is it asked for. Sizes are asked
    // again only when tracks without a known size appear, or at the 10-minute round.
    const held = queryClient.getQueryData<{ items: LibraryItem[] }>(["library"]);
    const { items } = held ?? (await listLibrary()), known = lastSizes;
    const need = round || !known || items.some((t) => !t.unresolved && !t.missing && known.sizes[String(t.id)] === undefined);
    const served = need ? await getLibrarySizes().then((s) => (lastSizes = s), () => known) : known;
    round = false;
    // Without Compact copies on the server, everything is kept in the original quality.
    const chosen = useOfflinePrefs.getState();
    const prefs = config.compact
      ? chosen
      : { ...chosen, offlineQuality: "original" as const, kept: chosen.kept.map((k) => ({ ...k, quality: undefined })) };
    const playlists: Record<string, PlaylistDetail> = {};
    for (const k of prefs.kept) {
      if (k.kind !== "playlist") continue;
      try {
        playlists[k.key] = await getPlaylist(k.key);
      } catch (e) {
        // A deleted playlist (or one from another library seen at this address) keeps nothing: forget it, so the
        // next sync does not ask again.
        if (e instanceof ApiError && e.status === 404) {
          const prefs = useOfflinePrefs.getState();
          prefs.set({ kept: prefs.kept.filter((x) => !(x.kind === "playlist" && x.key === k.key)) });
        }
      }
    }
    const stored = await listStored();
    const here = tracksHere(items, stored, prefs.offlineQuality);
    const sizes = { ...here.sizes, ...served?.sizes }, compactSizes = served?.compact;
    const aheadQuality = config.compact && chosen.streamingQuality === "compact" ? "compact" as const : "original" as const;
    const planFor = (autoOrder: number[]) => makePlan({ items, playlists, sizes, compactSizes, autoOrder, prefs, onPhone: APP_BUILD ? (it) => !!linkedFile(it.track_id || it.youtube_id) : undefined, ahead: aheadIds(), aheadQuality });
    // What this device has is shown from its own files; the server is asked only for what else belongs here.
    const showHere = () => publish(filesOf(plan = planFor(here.ids), stored));
    if (!shown) showHere();
    shown = true;
    // The server's order in this page's ids, which can come from an older list. While the two do not agree (`behind`)
    // nothing is deleted; the fresh list runs the sync again.
    const wants = prefs.autoCopies && prefs.budgetGb > 0 ? await getCachePlan(prefs.budgetGb).then((p) => p.tracks, () => null) : [];
    if (!wants || !served) return showHere(); // no server: nothing is fetched or deleted
    const idOf = new Map(items.map((it) => [trackKey(it), it.id]));
    const ids = new Set(idOf.values());
    const autoOrder: number[] = [];
    let behind = false;
    for (const t of wants) {
      const id = t.track_id ? idOf.get(t.track_id) : ids.has(t.id) ? t.id : undefined;
      if (id === undefined) { behind = true; continue; }
      if (id !== t.id || sizes[String(id)] === undefined) behind = true;
      autoOrder.push(id);
    }
    plan = planFor(autoOrder);
    useOffline.getState().patch({ sizes });

    const wanted = new Map(plan.entries.map((e) => [e.base, e]));
    // A copy of another version of the track is replaced quietly.
    const hadCopy = new Set(stored.filter((f) => f.complete).map((f) => f.base.split("_")[0]));
    for (const e of plan.entries) if (hadCopy.has(e.base.split("_")[0]) && !stored.some((f) => f.base === e.base)) refreshes.add(e.base);
    // A track whose file is not found on the server keeps its copy here: it may be the only one left.
    const lost = new Set(items.filter((t) => t.missing).map((t) => fileBase(trackKey(t), "", "original").split("_")[0]));
    for (const f of stored) {
      if (f.complete && lost.has(f.base.split("_")[0])) continue;
      if (wanted.has(f.base)) continue; // least wanted first is implicit: not in the plan
      // A quality change keeps the old copy (the service worker falls back to it) until the new one is complete.
      const next = otherQuality(f.base);
      if (f.complete && wanted.has(next) && !stored.some((s) => s.base === next && s.complete)) continue;
      if (f.complete && behind) continue;
      await removeStored(f.base);
    }
    const have = filesOf(plan, stored);

    const todo = plan.entries
      .filter((e) => !have.get(e.base)?.complete && !e.item.missing)
      .map((e) => ({ size: e.size, started: (have.get(e.base)?.have ?? 0) > 0, job: { base: e.base, quality: e.quality, url: audioUrl(e.item) + (e.quality === "compact" ? "&q=compact" : "") } as Job }));
    const allowed = networkAllows();
    // A big batch of new downloads goes to the browser (Background Fetch); the worker does the rest.
    const viaBrowser = allowed ? await backgroundBatch(todo.filter((t) => !t.started)) : new Set<string>();
    const jobs = todo.map((t) => t.job).filter((j) => !viaBrowser.has(new URL(j.url, location.origin).href));
    send({ type: "queue", jobs: allowed ? jobs : [] });
    if (viaBrowser.size) scheduleSync(30_000); // watch the browser's batch: a stalled one comes back to the worker
    publish(have);
    const complete = plan.entries.filter((e) => e.origin !== "ahead" && have.get(e.base)?.complete).map((e) => e.item);
    void reconcileAnalyses(complete);
    void reconcilePictures(complete);
  } catch {
    /* offline or server down: keep what is stored, try again later */
  } finally {
    running = false;
    useOffline.getState().patch({ known: true });
    if (again) {
      again = false;
      scheduleSync(0);
    }
  }
}

/** Rebuild the per-track and per-item status from the plan and what is on disk. */
function publish(have: Map<string, { have: number; complete: boolean }>) {
  if (!plan) return;
  const byTrack: Record<number, TrackStatus> = {};
  aheadReady.clear();
  const usage = { kept: 0, auto: 0 };
  for (const e of plan.entries) {
    if (e.origin === "ahead") { // play-ahead copies are the player's, not shown as kept
      if (have.get(e.base)?.complete) aheadReady.add(e.item.id);
      continue;
    }
    const f = have.get(e.base);
    const complete = !!f?.complete;
    byTrack[e.item.id] = { state: complete ? "stored" : "downloading", origin: e.origin, progress: e.size ? Math.min(1, (f?.have ?? 0) / e.size) : 0 };
    if (complete) usage[e.origin] += e.size;
  }
  for (const id of plan.local) byTrack[id] = { state: "stored", origin: "folder", progress: 1 };
  for (const id of plan.waiting) byTrack[id] ??= { state: "waiting", origin: "kept", progress: 0 };
  const kept: Record<string, { stored: number; total: number; waiting: number; bytes: number; ids: number[] }> = {};
  for (const [key, st] of Object.entries(plan.keptStats)) {
    kept[key] = { stored: st.ids.filter((id) => byTrack[id]?.state === "stored").length, total: st.ids.length, waiting: st.waiting, bytes: st.bytes, ids: st.ids };
  }
  useOffline.getState().patch({ known: true, byTrack, usage, kept, missingBytes: plan.missingBytes });
}

function onWorker(m: FromWorker) {
  if (!plan) return;
  const entry = plan.entries.find((e) => e.base === ("base" in m ? m.base : ""));
  if (!entry) return;
  if (entry.origin === "ahead") { // not shown (publish() skips them too); playable once complete
    if (m.type === "done") aheadReady.add(entry.item.id);
    return;
  }
  const s = useOffline.getState();
  if (m.type === "progress") {
    s.patch({ byTrack: { ...s.byTrack, [entry.item.id]: { state: "downloading", origin: entry.origin, progress: Math.min(1, m.have / (m.size || entry.size || Infinity)) } } });
  } else if (m.type === "done") {
    void removeStored(otherQuality(entry.base)).catch(() => {}); // the copy kept through a quality change
    const usage = { ...s.usage, [entry.origin]: s.usage[entry.origin] + m.size };
    const kept = { ...s.kept };
    for (const [key, st] of Object.entries(plan.keptStats)) {
      if (st.ids.includes(entry.item.id) && kept[key]) kept[key] = { ...kept[key], stored: kept[key].stored + 1 };
    }
    void keepAnalysis(entry.item);
    scheduleSync(5000); // its picture, once the downloads pause
    s.patch({ byTrack: { ...s.byTrack, [entry.item.id]: { state: "stored", origin: entry.origin, progress: 1 } }, usage, kept });
    // A track you asked to keep has arrived: the download-finished sound. Automatic copies and new versions of tracks already
    // here are silent.
    if (entry.origin === "kept" && !refreshes.delete(entry.base)) void playDoneSound();
  }
}

export { keptKey };

// Starts timers and listeners once per page: a hot update would add a second set, so reload instead (dev only).
if (import.meta.hot) import.meta.hot.dispose(() => location.reload());
