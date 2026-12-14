// The phone's Import preview, measured as it plays (docs/plan.md 17.1): the file's audio element is routed through an
// AnalyserNode so the logo and the backdrop follow it like the server preview (features/backdrop/live.ts).
import { setLiveSource, type LiveSource } from "@/features/backdrop/live";

/** Route `el` through a meter and report its playing to the logo; `close` lets it go (the editor closed). */
export function meterElement(el: HTMLAudioElement, resume: () => void) {
  let ctx: AudioContext | null = null;
  let src: LiveSource | null = null;
  try {
    ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    ctx.createMediaElementSource(el).connect(analyser);
    analyser.connect(ctx.destination);
    src = { analyser, pause: () => el.pause(), resume };
  } catch {
    // No Web Audio here: it plays unmeasured, as before.
    void ctx?.close();
    ctx = null;
  }
  const report = () => {
    // The element plays through the context, which a browser may hold suspended until a tap: started from the tap.
    if (!el.paused) void ctx?.resume();
    if (src) setLiveSource(src, !el.paused);
  };
  el.addEventListener("play", report);
  el.addEventListener("pause", report);
  el.addEventListener("ended", report);
  return {
    close() {
      el.removeEventListener("play", report);
      el.removeEventListener("pause", report);
      el.removeEventListener("ended", report);
      if (src) setLiveSource(null, false);
      void ctx?.close();
    },
  };
}
