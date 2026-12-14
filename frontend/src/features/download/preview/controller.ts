// Glue between the one-clock preview player and the stores: play/pause, seek, range, effect switches,
// and silence offsets.
import { getSilenceInfo } from "@/api";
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
      // The logo shows it and pauses it, the backdrop moves with it (docs/plan.md 17.1).
      if (player) setLiveSource((live ??= { analyser: player.analyser, pause: () => player?.pause(), resume: () => player?.paused && togglePreview() }), playing);
      if (playing) activateSession();
    },
    onWaiting: (waiting) => patch({ waiting }),
    // toast-passthrough: the preview player's own fixed sentences
    onError: (msg) => toastError(msg),
  });
  activateSession = attachMediaSession(player);
  return player;
}

/** The view went away: the preview stops, and the logo no longer offers it. */
export function stopPlayback() {
  player?.pause();
  setLiveSource(null, false);
}

/** Apply new thumb positions through the same rules as `updateRangeUI`. */
export function applyRange(start: number, end: number) {
  const p = usePreview.getState();
  const fx = useEffects.getState();
  const [s, e] = normalizeRange(start, end, {
    duration: p.duration, trimSilence: fx.trimSilence, leading: p.silence.leading, trailing: p.silence.trailing,
  });
  p.patch({ start: s, end: e });
  if (player && (player.currentTime < s || player.currentTime > e)) void player.seek(s);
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

/** Refresh silence offsets and snap the thumbs when the window stays >= 10 s. */
export async function updateSilenceVisualization() {
  const seq = ++silenceSeq;
  const fx = useEffects.getState();
  const src = useSource.getState();
  const pv = usePreview.getState();
  if (!fx.trimSilence || !src.loaded || (!src.url && !src.sourceId)) {
    pv.patch({ silence: { leading: 0, trailing: 0 } });
    applyRange(pv.start, pv.end);
    return;
  }
  try {
    const data = await getSilenceInfo({ silence_thresh: Number(fx.silenceThresh), ...sourceParam() });
    if (seq !== silenceSeq) return;
    const silence = { leading: data.leading_silence, trailing: data.trailing_silence };
    const cur = usePreview.getState();
    cur.patch({ silence });
    const newStart = silence.leading;
    const newEnd = cur.duration - silence.trailing;
    if (newEnd - newStart >= MIN_WINDOW) cur.patch({ start: sanitizeSecond(newStart, cur.duration), end: sanitizeSecond(newEnd, cur.duration) });
  } catch (e) {
    if (seq !== silenceSeq) return;
    console.error("Silence info fetch failed", e);
  }
  const cur = usePreview.getState();
  applyRange(cur.start, cur.end);
}

/** A new source invalidates any silence request still in flight. */
export function invalidateSilence() {
  silenceSeq++;
}

/** Click on the play button. */
export function togglePreview() {
  const pl = getPlayer();
  if (!pl.paused) {
    pl.pause();
    return;
  }
  const src = sourceParam();
  const fx = currentFx();
  const id = mixId(src, fx);
  const pv = usePreview.getState();
  const at = pv.pointer && pv.currentTime >= rangeStart() && pv.currentTime < rangeEnd() ? pv.currentTime : rangeStart();
  patch({ loading: true });
  void pl.play(id, src, fx, at).finally(() => patch({ loading: false }));
}

let fxTimer: ReturnType<typeof setTimeout> | undefined;
let hold = false;

/** The effects card is editing something else (a library track): its changes must not switch Import's preview. */
export function setPreviewHold(on: boolean) {
  hold = on;
  if (on) clearTimeout(fxTimer);
}

/** An effect changed: switch to that mix at the playhead (blended). Rapid changes settle first. */
export function onEffectChange() {
  clearTimeout(fxTimer);
  if (hold) return;
  fxTimer = setTimeout(() => {
    const pl = getPlayer();
    const src = sourceParam();
    if (!useSource.getState().loaded) return;
    const fx = currentFx();
    void pl.switchTo(mixId(src, fx), src, fx);
  }, 120);
}

/** Drop the loaded mix (new source / New). */
export function resetPreviewSession() {
  clearTimeout(fxTimer);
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
