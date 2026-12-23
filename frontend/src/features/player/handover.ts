// Taking over shared playback: load at the shared position, do the control, report started once the sound runs; the
// other device then fades out. No start within 8 s cancels it. Also reports while this device plays.
import { postShared, type LibraryItem, type SharedState } from "@/api";
import { toastError } from "@/app/toast";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { audioPosition, borrowed, dropLoad, getAudio, loadTrack, onAudio, playLoaded, soundsHere } from "./engine";
import { fadeTo } from "./fade";
import { withoutList } from "./keepList";
import { controlling } from "./controlState";
import { forgetControlled } from "./controlling";
import { lapseModes } from "./modes";
import { clearPress, notePress } from "./press";
import { readResume } from "./resume";
import { freeze, me, needsTakeover, noteState, onAsk, onRejoin, onState, onUnowned, pressedHere, setTaking, stopHere, sharedListIds, sharedPlaying, sharedPosition, useShared } from "./shared";
import { drop } from "./stream";

const START_MS = 8000;
const REPORT_MS = 15000; // while playing; changes are reported at once (the server waits 45 s, playback.SILENT_S)
let busy = false;
/** Controls pressed while a takeover runs: done here once it succeeds (a pause right after play must not be lost). */
let queued: [() => void, boolean?][] = [];
let lastListSig = "";

/** A takeover is running (its result decides whether controls act here). */
export const handoverBusy = () => busy;

/** Run a player control here: directly when this device plays or the server is away, else after a handover.
 *  `resume`: whether the sound should run after the control (default: as it was on the other device). `there`: what is done
 *  instead while this device controls another one. */
export function control(action: () => void, resume?: boolean, there?: () => void) {
  if (controlling()) return there?.();
  forgetControlled();
  lapseModes();
  if (resume) notePress();
  if (busy) {
    queued.push([action, resume]);
    return;
  }
  if (needsTakeover()) void takeOver(action, resume);
  else runHere(action, resume);
}

/** Without the server. Another device's track on screen is loaded here, at the position shown, once it should sound. */
function runHere(action: () => void, resume = false) {
  if (!borrowed()) return action();
  freeze();
  if (!resume) return action();
  const { track } = usePlayer.getState();
  if (track) loadTrack(track, { autoplay: false, startAt: usePlayerTime.getState().currentTime });
  action();
  if (track && !soundsHere()) playLoaded();
}

/** The takeover is over: what was pressed meanwhile. */
function release() {
  busy = false;
  const later = queued;
  queued = [];
  later.forEach(([fn, resume]) => control(fn, resume));
}

const key = (t: { track_id?: string | null; youtube_id: string }) => t.track_id || t.youtube_id;

function once(el: HTMLAudioElement, ev: string, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const done = (ok: boolean) => { el.removeEventListener(ev, on); clearTimeout(t); resolve(ok); };
    const on = () => done(true);
    const t = setTimeout(() => done(false), ms);
    el.addEventListener(ev, on);
  });
}

const loaded = (el: HTMLAudioElement) => !!el.getAttribute("src") && !el.error && el.readyState >= 1;

/** This device plays and the server does not know (it restarted, or the stream was away when Play was pressed): say
 *  so, without touching the sound. Refused over and over, another device has the player and this one stops. */
async function claimAgain(s: SharedState) {
  if (busy || !usePlayer.getState().track) return;
  busy = true;
  if (!soundsHere()) clearPress(); // paused: one that plays goes first
  setTaking(true);
  let last: SharedState | null = s;
  try {
    for (let i = 0; i < 3 && last; i++) {
      const r = await postShared("take", { device: me, version: last.version });
      const done = r.ok ? await postShared("started", { device: me, ...snapshot(true) }) : r;
      last = done.state;
      noteState(last);
      if (done.ok || !last) break; // claimed; or the server is away: its next state asks again
      if (i === 2) await stopHere();
    }
  } finally {
    setTaking(false);
    if (last) await onState(last);
    release();
  }
}

async function takeOver(action: () => void, resume?: boolean) {
  let s = useShared.getState().state;
  if (busy || !s) return;
  busy = true;
  notePress();
  const el = getAudio();
  try {
    let r = await postShared("take", { device: me, version: s.version });
    // An older view (the server restarted, say): once more with the new one, unless another device is taking over.
    if (!r.ok && r.state && !r.state.incoming) {
      noteState(r.state);
      s = r.state;
      r = await postShared("take", { device: me, version: s.version });
    }
    if (!r.ok) {
      if (r.state) {
        queued = [];
        return void (await onState(r.state)); // someone else was faster: this player now shows that
      }
      drop();
      runHere(action, resume);
      return;
    }
    noteState(r.state);
    setTaking(true);
    const wantPlay = resume ?? sharedPlaying(s);
    const track = usePlayer.getState().track;
    if (track && (s.active || borrowed() || !loaded(el))) {
      loadTrack(track, { autoplay: false, startAt: placeOf(track, s) });
      await once(el, "loadedmetadata", START_MS);
    }
    el.volume = 0;
    action();
    if (wantPlay && el.paused) void el.play().catch(() => {});
    const playing = !el.paused && (el.readyState >= 3 || (await once(el, "playing", START_MS)));
    if (wantPlay && !playing) throw new Error("no sound");
    void fadeTo(el, 1, 150);
    const done = await postShared("started", { device: me, ...snapshot(true) });
    if (!done.ok && done.state) throw new Error("too late");
    setTaking(false);
    if (done.state) await onState(done.state); // active now, without waiting for the event stream
    else drop(); // the server went away meanwhile: the music plays here, and it hears of it when it is back
    // Until now the player mirrored the other device's play state; from here it shows its own audio's.
    usePlayer.getState().patch({ playing: !el.paused, loading: false });
  } catch {
    queued = [];
    dropLoad();
    el.pause();
    el.volume = 1;
    void postShared("cancel", { device: me });
    useShared.setState({ failed: true });
    toastError("Could not play here");
  } finally {
    setTaking(false);
    release();
  }
}

/** Where the track goes on: where the other device is in it, else the position on screen, else the saved one. */
function placeOf(track: LibraryItem, s: SharedState): number {
  if (s.active && s.track_id === key(track)) return sharedPosition(s);
  const saved = readResume();
  return usePlayerTime.getState().currentTime || (saved?.key === key(track) ? saved.t : 0);
}

/** What this device plays, for the server. The play list only when it changed (or `full`). */
export function snapshot(full = false) {
  const p = usePlayer.getState();
  const el = getAudio();
  const ids = p.list.map(key);
  const sig = `${ids.length}:${ids.join(",")}`;
  const withList = full || sig !== lastListSig || sharedListIds().join(",") !== ids.join(",");
  lastListSig = sig;
  const list = withoutList() ? {} : {
    pos: p.pos, order: p.order, queue: p.queue.map((e) => key(e.track)), shuffle: p.shuffle, repeat: p.repeat, label: p.contextLabel,
    ...(withList ? { list: ids } : {}),
  };
  return {
    position: audioPosition() || 0, playing: !el.paused, pressed: pressedHere(), duration: Number.isFinite(el.duration) ? el.duration : 0,
    track_id: p.track ? key(p.track) : null, ...list,
  };
}

let pending: ReturnType<typeof setTimeout> | null = null;
/** Report soon (changes come in bursts: a new track sets several fields at once). */
export function reportSoon(delay = 250) {
  const { state, connected } = useShared.getState();
  if (!connected || state?.active !== me || busy || controlling()) return;
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    if (!useShared.getState().connected) return;
    void postShared("report", { device: me, ...snapshot() }).then((r) => {
      if (!r.ok && r.state) void onState(r.state); // another device took over meanwhile
    });
  }, delay);
}

let started = false;
/** Reports while active (every 5 s and on changes), and answer "play on this device" from another device's list. */
export function startReports() {
  if (started) return;
  started = true;
  for (const ev of ["play", "pause", "seeked", "loadedmetadata"] as const) onAudio(ev, () => reportSoon());
  usePlayer.subscribe((s, prev) => {
    if (s.track?.id !== prev.track?.id || s.pos !== prev.pos || s.order !== prev.order || s.queue !== prev.queue
      || s.shuffle !== prev.shuffle || s.repeat !== prev.repeat || s.list !== prev.list) reportSoon();
  });
  setInterval(() => !getAudio().paused && reportSoon(0), REPORT_MS);
  onAsk((s) => void takeOver(() => {}, sharedPlaying(s)));
  onUnowned((s) => void claimAgain(s));
  onRejoin(() => {
    if (!usePlayer.getState().track) return;
    lastListSig = "";
    reportSoon(0);
  });
  // Closing or reloading the playing tab stops its sound: say so at once, or other devices would show it playing
  // until its missing reports mark it as not answering (45 s).
  window.addEventListener("pagehide", () => {
    const { state, connected } = useShared.getState();
    if (!connected || state?.active !== me) return;
    const body = JSON.stringify({ device: me, playing: false, position: getAudio().currentTime || 0 });
    navigator.sendBeacon?.("/playback/report", new Blob([body], { type: "application/json" }));
  });
  // Never let a reload drop the list from the server's view: the first report after becoming active sends it.
  useShared.subscribe((s, prev) => {
    if (s.state?.active === me && prev.state?.active !== me) lastListSig = "";
  });
}


// Starts timers and listeners once per page: a hot update would add a second set, so reload instead (dev only).
if (import.meta.hot) import.meta.hot.dispose(() => location.reload());
