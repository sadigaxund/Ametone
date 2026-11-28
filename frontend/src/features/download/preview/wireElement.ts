// Event wiring of one preview <audio> element. Events are ignored unless they come from the
// ACTIVE element. Positions are source time (`engine.origin + element.currentTime`).
import { bufferedEnd } from "./audioHelpers";
import type { PreviewEngine } from "./engine";
import type { EngineHooks } from "./engineHooks";

const LOOP_GUARD = 0.04;

export function wireElement(eng: PreviewEngine, el: HTMLAudioElement, h: EngineHooks) {
  el.addEventListener("error", () => {
    if (el !== eng.active) return;
    if (!el.src || el.src === window.location.href) return;
    h.onError(`Preview error: ${el.error ? el.error.message : "source failure"}`);
    eng.isStreaming = false;
    eng.stopPlayback();
  });
  el.addEventListener("playing", () => {
    if (el !== eng.active) return;
    eng.isStreaming = false;
    h.onPlaying();
  });
  el.addEventListener("timeupdate", () => {
    if (el !== eng.active) return;
    const cur = eng.origin + el.currentTime;
    if (!h.duration()) return;
    if (cur >= h.rangeEnd() - LOOP_GUARD) {
      if (eng.origin > 0) {
        eng.seek(h.rangeStart()); // on a tail the loop point may be a new tail
        return;
      }
      if (eng.partial && h.rangeStart() > bufferedEnd(el)) return;
      try { el.currentTime = h.rangeStart(); } catch { /* ignore */ }
      return;
    }
    h.onTime(cur);
  });
  el.addEventListener("pause", () => {
    if (el === eng.active) h.onPause();
  });
  el.addEventListener("ended", () => {
    if (el !== eng.active) return;
    if (eng.origin > 0) {
      eng.seek(h.rangeStart()); // the tail reached the end of the track: loop
      return;
    }
    if (eng.partial) return; // the render stream ended (done or failed): the controller decides
    try {
      el.currentTime = h.rangeStart();
      void el.play();
    } catch {
      eng.stopPlayback();
    }
  });
}
