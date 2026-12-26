// Glue between the one-clock preview player and the stores: play/pause, seek, range, effect switches,
// and silence offsets.
import { getSilenceInfo } from "@/api";
import { sessionHolds } from "@/app/sessionGate";
import { addSound, soundStarts, soundStops } from "@/app/sounds";
import { toastError } from "@/app/toast";
import { useEffects } from "@/stores/downloadEffects";
import { useSource } from "@/stores/downloadSource";
import { usePreview } from "@/stores/previewStore";
import { currentFx, mixId, sourceParam } from "./mixFx";
import { normalizeRange, MIN_WINDOW, sanitizeSecond } from "./range";
import { SegmentPlayer } from "./player";
import { attachMediaSession } from "./mediaSession";
import { noteHeard, setSource } from "./bars";
import { getSourceEnvelope } from "@/api/preview";
import { setLiveSource, type LiveSource } from "@/features/backdrop/live";

const rangeStart = () => usePreview.getState().start || 0;
const rangeEnd = () => usePreview.getState().end || usePreview.getState().duration;
const patch = (p: Parameters<ReturnType<typeof usePreview.getState>["patch"]>[0]) => usePreview.getState().patch(p);

let player: SegmentPlayer | null = null;
let live: LiveSource | null = null;
let activateSession: () => void = () => {};

/** Lazily created singleton (the audio clock outlives the view). */
export function getPlayer(): SegmentPlayer {
  if (player) return player;
  player = new SegmentPlayer({
    range: () => ({ start: rangeStart(), end: rangeEnd() }),
    onTime: (t) => {
      patch({ currentTime: t, readyUntil: player?.readyUntil() ?? 0 });
      if (player) noteHeard(t, player.mixId, !player.paused);
    },
    onPlaying: (playing) => {
      patch({ playing, loading: false, pointer: true });
      // The logo shows it and pauses it, the backdrop moves with it.
      if (player) setLiveSource((live ??= { analyser: player.analyser, pause: () => player?.pause(), resume: () => player?.paused && togglePreview() }), playing);
      if (playing) {
        soundStarts("preview");
        activateSession();
      } else soundStops("preview");
    },
    onWaiting: (waiting) => patch({ waiting }),
    // toast-passthrough: the preview player's own fixed sentences
    onError: (msg) => toastError(msg),
  });
  activateSession = attachMediaSession(player);
  return player;
}

/** Pause where it is; one still loading does not start. */
export function pausePreview() {
  dropStart();
  player?.pause();
}

/** The view went away: the preview stops, and the logo no longer offers it. */
export function stopPlayback() {
  pausePreview();
  setLiveSource(null, false);
}

function moveRange(start: number, end: number) {
  patch({ start, end });
  if (player && (player.currentTime < start || player.currentTime > end)) void player.seek(start);
}

/** Apply new thumb positions through the same rules as `updateRangeUI`. `by`: the handle the user moves. */
export function applyRange(start: number, end: number, by?: "start" | "end") {
  const p = usePreview.getState();
  const { trimSilence } = useEffects.getState();
  const { leading, trailing } = p.silence;
  const keep = { start: p.cut.start && by !== "start", end: p.cut.end && by !== "end" };
  const [s, e] = normalizeRange(start, end, { duration: p.duration, trimSilence, leading, trailing, keep });
  // Moved to the edge of the sound it is no cut any more.
  const edge = trimSilence ? [leading, p.duration - trailing] : [0, p.duration];
  if (by) patch({ cut: {
    start: s === p.start ? p.cut.start : s !== sanitizeSecond(edge[0]!, p.duration),
    end: e === p.end ? p.cut.end : e !== sanitizeSecond(edge[1]!, p.duration),
  } });
  moveRange(s, e);
}

const trimKey = () => {
  const { trimSilence, silenceThresh } = useEffects.getState();
  return trimSilence ? String(silenceThresh) : "";
};

/** The editor opened a track with this cut (null: none on that side). `savedTrim`: the threshold it was saved with. */
export function openRange(start: number | null, end: number | null, savedTrim: number | null) {
  const { duration } = usePreview.getState();
  patch({ cut: { start: !!start, end: end !== null && end < Math.floor(duration) } });
  applyRange(start ?? 0, end ?? duration);
  const now = usePreview.getState();
  patch({ opened: { trim: trimKey(), savedTrim, start: now.start, end: now.end } });
}

/** How far before the end knob the playhead lands when it is released (R12): enough to hear the loop point. */
const END_KNOB_LEAD = 3;

/** R12: start knob released -> playhead to start; end knob -> max(start, end - 3 s). Playing keeps playing. */
export function commitRangeKnob(thumb: 0 | 1) {
  const { start, end } = usePreview.getState();
  seekTo(thumb === 0 ? start : Math.max(start, end - END_KNOB_LEAD));
}

/** Full-length range for a new source. */
export function initRange(duration: number) {
  patch({ duration, start: 0, end: sanitizeSecond(duration, duration) });
  applyRange(0, duration);
}

let silenceSeq = 0;

async function silenceAt(thresh: number) {
  const data = await getSilenceInfo({ silence_thresh: thresh, ...sourceParam() });
  return { leading: data.leading_silence, trailing: data.trailing_silence };
}

/** A track saved at the edges its own Trim found has no cut there: those handles follow the Trim again. */
async function cutsOfOpened() {
  const { opened } = usePreview.getState();
  if (opened?.savedTrim == null) return;
  const s = await silenceAt(opened.savedTrim);
  const { duration, cut, start, end } = usePreview.getState();
  if (usePreview.getState().opened !== opened) return;
  const edge = (v: number, at: number) => v === sanitizeSecond(at, duration);
  patch({
    opened: { ...opened, savedTrim: null },
    cut: {
      start: cut.start && !(start === opened.start && edge(start, s.leading)),
      end: cut.end && !(end === opened.end && edge(end, duration - s.trailing)),
    },
  });
}

/** Refresh the silence offsets; handles without a cut of their own go to the edges of the sound. */
export async function updateSilenceVisualization() {
  const seq = ++silenceSeq;
  const fx = useEffects.getState();
  const src = useSource.getState();
  let silence = { leading: 0, trailing: 0 };
  await cutsOfOpened().catch(() => {});
  if (seq !== silenceSeq) return;
  if (fx.trimSilence && src.loaded && (src.url || src.sourceId)) {
    try {
      silence = await silenceAt(Number(fx.silenceThresh));
    } catch (e) {
      if (seq === silenceSeq) console.error("Silence info fetch failed", e);
      return;
    }
    if (seq !== silenceSeq) return;
  }
  const { cut, duration, opened, start, end } = usePreview.getState();
  patch({ silence });
  const [from, to] = opened?.trim === trimKey() ? [opened.start, opened.end] : [silence.leading, duration - silence.trailing];
  let next = [cut.start ? start : from, cut.end ? end : to] as [number, number];
  if (next[1] - next[0] < MIN_WINDOW) next = [start, end];
  if (opened?.trim !== trimKey()) next = normalizeRange(...next, { duration, trimSilence: fx.trimSilence, ...silence, keep: cut });
  moveRange(cut.start ? start : next[0], cut.end ? end : next[1]);
}

/** A new source invalidates any silence request still in flight. */
export function invalidateSilence() {
  silenceSeq++;
}

/** The play that waits for its first sound (the server may still fetch the track). */
let starting: AbortController | null = null;
function dropStart() {
  if (!starting) return;
  starting.abort();
  starting = null;
  patch({ loading: false, waiting: false });
}

/** Click on the play button: play, pause, or stop waiting for a play that still loads. */
export function togglePreview() {
  if (starting || (player && !player.paused)) return pausePreview();
  if (!sessionHolds(startPreview)) startPreview();
}

function startPreview() {
  const pl = getPlayer();
  const src = sourceParam();
  const fx = currentFx();
  const id = mixId(src, fx);
  const pv = usePreview.getState();
  const at = pv.pointer && pv.currentTime >= rangeStart() && pv.currentTime < rangeEnd() ? pv.currentTime : rangeStart();
  starting?.abort();
  const mine = (starting = new AbortController());
  patch({ loading: true });
  void pl.play(id, src, fx, at, mine.signal).finally(() => {
    if (starting !== mine) return;
    starting = null;
    patch({ loading: false });
  });
}

let fxTimer: ReturnType<typeof setTimeout> | undefined;

/** An effect changed: switch to that mix at the playhead (blended). Rapid changes settle first. */
export function onEffectChange() {
  clearTimeout(fxTimer);
  fxTimer = setTimeout(() => {
    const pl = getPlayer();
    const src = sourceParam();
    if (!useSource.getState().loaded) return;
    if (starting) return startPreview(); // not heard yet: it starts with the new settings
    const fx = currentFx();
    void pl.switchTo(mixId(src, fx), src, fx);
  }, 120);
}

addSound("preview", {
  giveWay: (to) => (to === "phone" ? pausePreview() : stopPlayback()), // the phone editor has just put itself on the logo
  call: { pause: pausePreview, resume: () => { if (player?.paused && !starting) startPreview(); } },
});

/** Drop the loaded mix (new source / New). */
export function resetPreviewSession() {
  clearTimeout(fxTimer);
  dropStart();
  player?.stop();
  patch({ waiting: false, readyUntil: 0 });
  setSource(null);
}

/** The source's Before bars (after a source loads). */
export async function loadBars() {
  const src = sourceParam();
  try {
    const env = await getSourceEnvelope(src);
    if (JSON.stringify(sourceParam()) === JSON.stringify(src)) setSource(env.db);
  } catch {
    /* no bars: the panel draws a flat line */
  }
}

/** Click-to-seek on the track. */
export function seekTo(t: number) {
  patch({ pointer: true, currentTime: t });
  void getPlayer().seek(t);
}
