// Taking over shared playback: load at the shared position, do the control, report started once the sound runs; the
// other device then fades out. No start within 8 s cancels it. Reports while this device plays: reports.ts.
import { postShared, type LibraryItem, type SharedState } from "@/api";
import { sessionHolds } from "@/app/sessionGate";
import { toastError } from "@/app/toast";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { borrowed, dropLoad, getAudio, loadTrack, playLoaded, soundsHere } from "./engine";
import { fadeTo } from "./fade";
import { controlling } from "./controlState";
import { forgetControlled } from "./controlling";
import { lapseModes } from "./modes";
import { clearPress, notePress } from "./press";
import { readResume } from "./resume";
import { freeze, me, needsTakeover, noteState, onState, setTaking, stopHere, sharedPlaying, sharedPosition, useShared } from "./shared";
import { snapshot } from "./snapshot";
import { drop } from "./stream";
import { trackKey } from "@/util/trackKey";

const START_MS = 8000;
/** The server says within this time whether the player may be taken; else the track plays here at once. */
const TAKE_MS = 300;
let busy = false;
/** Controls pressed while a takeover runs: done here once it succeeds (a pause right after play must not be lost). */
let queued: [() => void, boolean?][] = [];
/** This device plays already, and the server is still being asked. */
let ahead = false;

/** A takeover is running (its result decides whether controls act here). */
export const handoverBusy = () => busy;

/** Run a player control here: directly when this device plays or the server is away, else after a handover.
 *  `resume`: whether the sound should run after the control (default: as it was on the other device). `there`: what is done
 *  instead while this device controls another one. */
export function control(action: () => void, resume?: boolean, there?: () => void) {
  if (controlling()) return there?.();
  if (resume && sessionHolds(() => control(action, resume, there))) return;
  forgetControlled();
  lapseModes();
  if (resume) notePress();
  if (busy) {
    queued.push([action, resume]);
    return;
  }
  if (needsTakeover() && !ahead) void takeOver(action, resume);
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
export async function claimAgain(s: SharedState) {
  if (busy || ahead || !usePlayer.getState().track) return;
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

/** Ask for the player. An older view (the server restarted, say): once more with the new one, unless another device is
 *  taking over. */
async function askFor(s: SharedState) {
  const r = await postShared("take", { device: me, version: s.version });
  if (r.ok || !r.state || r.state.incoming) return r;
  noteState(r.state);
  return postShared("take", { device: me, version: r.state.version });
}

export async function takeOver(action: () => void, resume?: boolean) {
  const s = useShared.getState().state;
  if (busy || ahead || !s) return;
  busy = true;
  notePress();
  const el = getAudio();
  try {
    const asked = askFor(s);
    const r = await Promise.race([asked, new Promise<null>((go) => setTimeout(() => go(null), TAKE_MS))]);
    if (!r) return void playAhead(s, action, resume, asked);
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
    if (!ahead) setTaking(false);
    release();
  }
}

/** The server takes its time: the track plays here now, and the player is taken over once it answers. Without an answer
 *  it hears of it when it is back, and the last Play pressed wins. */
async function playAhead(s: SharedState, action: () => void, resume: boolean | undefined, asked: ReturnType<typeof askFor>) {
  const { track } = usePlayer.getState(), want = resume ?? sharedPlaying(s);
  ahead = true;
  setTaking(true);
  if (track && (s.active || borrowed() || !loaded(getAudio()))) loadTrack(track, { autoplay: false, startAt: placeOf(track, s) });
  action();
  if (want && !soundsHere()) playLoaded();
  const r = await asked;
  let last = r.state, claim = false;
  if (r.ok) {
    const until = Date.now() + START_MS;
    while (soundsHere() && getAudio().readyState < 3 && Date.now() < until) await new Promise((go) => setTimeout(go, 50));
    if (want && soundsHere() && getAudio().readyState < 3) {
      dropLoad();
      getAudio().pause();
      last = (await postShared("cancel", { device: me })).state;
      toastError("Could not play here");
    } else {
      const done = await postShared("started", { device: me, ...snapshot(true) });
      last = done.state;
      claim = !done.ok;
    }
  } else claim = true;
  ahead = false;
  setTaking(false);
  if (!last) drop();
  else if (claim && soundsHere()) await claimAgain(last); // another device was quicker: the last Play pressed wins
  else await onState(last);
}

/** Where the track goes on: where the other device is in it, else the position on screen, else the saved one. */
function placeOf(track: LibraryItem, s: SharedState): number {
  if (s.active && s.track_id === trackKey(track)) return sharedPosition(s);
  const saved = readResume();
  return usePlayerTime.getState().currentTime || (saved?.key === trackKey(track) ? saved.t : 0);
}
