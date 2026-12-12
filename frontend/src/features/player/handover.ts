// Taking over shared playback, and reporting while this device makes the sound (docs/shared-playback-design.md).
// A player control used here while another device plays: take → load at the shared position → do the control →
// once the sound starts (150 ms fade in) report started; the other device fades out when it sees that. A handover that
// does not start within 8 s is cancelled and the music stays where it was.
import { postShared, type SharedState } from "@/api";
import { toastError } from "@/app/toast";
import { usePlayer } from "@/stores/playerStore";
import { dropLoad, getAudio, loadTrack, onAudio } from "./engine";
import { fadeTo } from "./fade";
import { readResume } from "./resume";
import { me, needsTakeover, noteState, onAsk, onState, onUnowned, setTaking, stopHere, sharedListIds, sharedPlaying, sharedPosition, useShared } from "./shared";

const START_MS = 8000;
const REPORT_MS = 5000;
let busy = false;
/** Controls pressed while a takeover runs: done here once it succeeds (a pause right after play must not be lost). */
let queued: (() => void)[] = [];
let lastListSig = "";

/** Run a player control here: directly when this device plays (or nothing is shared), else after a handover.
 *  `resume`: whether the sound should run after the control (default: as it was on the other device). */
/** A takeover is running (its result decides whether controls act here). */
export const handoverBusy = () => busy;

export function control(action: () => void, resume?: boolean) {
  if (busy) {
    queued.push(action);
    return;
  }
  if (!needsTakeover()) return action();
  void takeOver(action, resume);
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
    busy = false;
    const later = queued;
    queued = [];
    later.forEach((fn) => control(fn));
  }
}

async function takeOver(action: () => void, resume?: boolean) {
  const s = useShared.getState().state;
  if (busy || !s) return;
  busy = true;
  const el = getAudio();
  try {
    const r = await postShared("take", { device: me, version: s.version });
    if (!r.ok) {
      if (r.state) await onState(r.state); // someone else was faster: this player now shows that
      return;
    }
    noteState(r.state);
    setTaking(true);
    const wantPlay = resume ?? sharedPlaying(s);
    const track = usePlayer.getState().track;
    // Nobody plays (a server just started): the track loaded here is the one to go on with, where it is; a track that
    // failed to load is loaded again at its saved place. Taking the server's position would start it over.
    if (track && (s.active || !loaded(el))) {
      const saved = s.active ? null : readResume();
      loadTrack(track, { autoplay: false, startAt: s.active ? sharedPosition(s) : saved?.key === key(track) ? saved.t : 0 });
      await once(el, "loadedmetadata", START_MS);
    }
    el.volume = 0;
    action();
    if (wantPlay && el.paused) void el.play().catch(() => {});
    const playing = !el.paused && (el.readyState >= 3 || (await once(el, "playing", START_MS)));
    if (wantPlay && !playing) throw new Error("no sound");
    void fadeTo(el, 1, 150);
    const done = await postShared("started", { device: me, ...snapshot(true) });
    if (!done.ok) throw new Error("too late");
    setTaking(false);
    if (done.state) await onState(done.state); // active now, without waiting for the event stream
    // The mirror showed the other device's play state; from now on this player shows its own audio (a Pause pressed
    // here starts nothing, so no pause event would correct it).
    usePlayer.getState().patch({ playing: !el.paused, loading: false });
    busy = false;
    const later = queued;
    queued = [];
    later.forEach((fn) => fn());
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
    busy = false;
  }
}

/** What this device plays, for the server. The play list only when it changed (or `full`). */
function snapshot(full = false) {
  const p = usePlayer.getState();
  const el = getAudio();
  const ids = p.list.map(key);
  const sig = `${ids.length}:${ids.join(",")}`;
  const withList = full || sig !== lastListSig || sharedListIds().join(",") !== ids.join(",");
  lastListSig = sig;
  return {
    position: el.currentTime || 0, playing: !el.paused, duration: Number.isFinite(el.duration) ? el.duration : 0,
    track_id: p.track ? key(p.track) : null, pos: p.pos, order: p.order, queue: p.queue.map((e) => key(e.track)),
    shuffle: p.shuffle, repeat: p.repeat, label: p.contextLabel, ...(withList ? { list: ids } : {}),
  };
}

let pending: ReturnType<typeof setTimeout> | null = null;
/** Report soon (changes come in bursts: a new track sets several fields at once). */
export function reportSoon(delay = 250) {
  const { state, connected } = useShared.getState();
  if (!connected || state?.active !== me || busy) return;
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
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
  // Closing or reloading the playing tab stops its sound: say so at once, or other devices would show it playing
  // until its missing reports mark it as not answering (20 s).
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
