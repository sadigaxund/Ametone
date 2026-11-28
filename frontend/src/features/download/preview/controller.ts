// Glue between the preview engine and the zustand stores (everything the old
// preview.js did outside the two <audio> elements).
import { getSilenceInfo } from "@/api";
import { toastError } from "@/app/toast";
import { useEffects } from "@/stores/downloadEffects";
import { useSource } from "@/stores/downloadSource";
import { snapshotKey, useMixer } from "@/stores/mixerStore";
import { usePreview } from "@/stores/previewStore";
import { PreviewEngine } from "./engine";
import { effectParams, previewUrlFrom, sourceParam } from "./fx";
import { normalizeRange, MIN_WINDOW, sanitizeSecond } from "./range";
import { recordSnapshot } from "./snapshots";
import { attachMediaSession } from "./mediaSession";
import { blockSeek, cancelRender, playMix, renderBusy, renderMode, seekTail } from "./render";
import { dropTail } from "./tail";

const rangeStart = () => usePreview.getState().start || 0;
const rangeEnd = () => usePreview.getState().end || usePreview.getState().duration;

let engine: PreviewEngine | null = null;
let activateSession: () => void = () => {};

/** Lazily created singleton (the audio elements outlive the view). */
export function getEngine(): PreviewEngine {
  if (engine) return engine;
  engine = new PreviewEngine({
    rangeStart,
    rangeEnd,
    duration: () => usePreview.getState().duration,
    onPlaying: () => {
      usePreview.getState().patch({ playing: true, loading: false, pointer: true });
      activateSession();
    },
    onPause: () => usePreview.getState().patch({ playing: false }),
    onTime: (currentTime) => usePreview.getState().patch({ currentTime }),
    onLoadingChange: (loading) => usePreview.getState().patch({ loading }),
    onError: (msg) => toastError(msg),
    onStopped: () => {
      cancelRender();
      usePreview.getState().patch({ playing: false, loading: false, pointer: false, currentTime: 0 });
    },
    onTailSeek: (t) => (engine ? seekTail(engine, t) : false),
    onTailRetired: dropTail,
    onSeekBlocked: (t) => {
      blockSeek(t);
      usePreview.getState().patch({ currentTime: engine?.currentTime ?? 0 }); // the audio did not move
    },
  });
  activateSession = attachMediaSession(engine);
  return engine;
}

export const stopPlayback = () => engine?.stopPlayback();

/** Apply new thumb positions through the same rules as `updateRangeUI`. */
export function applyRange(start: number, end: number) {
  const p = usePreview.getState();
  const fx = useEffects.getState();
  const [s, e] = normalizeRange(start, end, {
    duration: p.duration, trimSilence: fx.trimSilence, leading: p.silence.leading, trailing: p.silence.trailing,
  });
  p.patch({ start: s, end: e });
  engine?.clampIntoRange(s, e);
}

/** How far before the end knob the playhead lands when it is released (R12): enough to hear the loop point. */
const END_KNOB_LEAD = 3;

/** R12: a knob was released (or its keyboard changes settled). Start knob -> playhead snaps to start; end knob ->
 *  playhead jumps to max(start, end - 3 s). Playing keeps playing; paused only moves the playhead. */
export function commitRangeKnob(thumb: 0 | 1) {
  const { start, end } = usePreview.getState();
  seekTo(thumb === 0 ? start : Math.max(start, end - END_KNOB_LEAD));
}

/** `initRangeSlider`: full-length range for a new source. */
export function initRange(duration: number) {
  usePreview.getState().patch({ duration, start: 0, end: sanitizeSecond(duration, duration) });
  applyRange(0, duration);
}

let silenceSeq = 0;

/** `updateSilenceVisualization`: refresh offsets and snap the thumbs when the window stays >= 10 s. */
export async function updateSilenceVisualization() {
  const seq = ++silenceSeq;
  const fx = useEffects.getState();
  const src = useSource.getState();
  const pv = usePreview.getState();
  const none = { leading: 0, trailing: 0 };
  if (!fx.trimSilence || !src.loaded || (!src.url && !src.sourceId)) {
    pv.patch({ silence: none });
    applyRange(pv.start, pv.end);
    return;
  }
  try {
    const data = await getSilenceInfo({ silence_thresh: Number(fx.silenceThresh), ...sourceParam() });
    if (seq !== silenceSeq) return; // a newer request (or a new source) superseded this one
    const silence = { leading: data.leading_silence, trailing: data.trailing_silence };
    const cur = usePreview.getState();
    cur.patch({ silence });
    const newStart = silence.leading;
    const newEnd = cur.duration - silence.trailing;
    if (newEnd - newStart >= MIN_WINDOW) {
      cur.patch({ start: sanitizeSecond(newStart, cur.duration), end: sanitizeSecond(newEnd, cur.duration) });
    }
  } catch (e) {
    if (seq !== silenceSeq) return;
    console.error("Silence info fetch failed", e);
  }
  const cur = usePreview.getState();
  applyRange(cur.start, cur.end);
}

/** A new source invalidates any silence request still in flight (plan T7). */
export function invalidateSilence() {
  silenceSeq++;
}

/** Click on the play button. */
export function togglePreview() {
  const eng = getEngine();
  if (!eng.paused) {
    if (renderMode() === "wait") cancelRender(); // only waiting for a render: drop the pending switch
    eng.pause();
    return;
  }
  const p = effectParams();
  const url = previewUrlFrom(p);
  const resume = eng.currentSrc === url && eng.currentTime > 0;
  recordSnapshot(p); // A/B: remember this combo (sets it active)
  void playMix(eng, url, resume ? eng.currentTime : rangeStart());
}

let fxTimer: ReturnType<typeof setTimeout> | undefined;

/** An effect changed: re-render live at the playhead when playing, else drop the active chip. */
export function onEffectChange() {
  const eng = getEngine();
  if (eng.hasIntent || renderBusy()) {
    // One render for Low->Mid->High, not three; switchToken makes the last load win.
    clearTimeout(fxTimer);
    fxTimer = setTimeout(() => {
      const p = effectParams();
      recordSnapshot(p);
      void playMix(eng, previewUrlFrom(p), eng.currentTime);
    }, 250);
  } else {
    // Idle: select the matching mix when one exists (quality included), else drop the highlight.
    const key = snapshotKey(effectParams());
    const hit = useMixer.getState().snapshots.find((x) => snapshotKey(x.params) === key);
    useMixer.getState().setActive(hit?.id ?? null);
  }
}

/** Load a chip back into the controls and play it from the current playhead. */
export function loadSnapshot(id: number) {
  const mixer = useMixer.getState();
  const s = mixer.snapshots.find((x) => x.id === id);
  if (!s) return;
  const p = s.params;
  // Set the controls directly: this bypasses onEffectChange (the old _applyingSnapshot guard).
  useEffects.getState().patch({
    original: !!p.original,
    fastPreview: p.quality === "fast",
    eqOn: !!p.eq_preset,
    ...(p.eq_preset ? { eqPreset: p.eq_preset } : {}),
    enhanceMode: p.enhance_mode || "",
    ...(p.enhance_intensity ? { enhanceIntensity: p.enhance_intensity } : {}),
    normalize: !!p.normalize,
    ...(p.normalize_i ? { normalizeI: p.normalize_i } : {}),
  });
  mixer.setActive(id);
  clearTimeout(fxTimer); // kill a stale onEffectChange debounce
  const eng = getEngine();
  const pos = eng.currentSrc && eng.currentTime > 0 ? eng.currentTime : rangeStart();
  void playMix(eng, previewUrlFrom(p), pos);
}

/** Drop the loaded mix and any pending re-render (new source / New). */
export function resetPreviewSession() {
  clearTimeout(fxTimer);
  cancelRender();
  engine?.forgetSource();
}

/** Click-to-seek on the track: move the playhead, only touching audio when a mix is loaded. */
export function seekTo(t: number) {
  usePreview.getState().patch({ pointer: true, currentTime: t });
  if (engine?.currentSrc) engine.seek(t);
}
