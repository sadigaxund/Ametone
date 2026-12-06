// Runs the music analysis off the page's thread (analyse.ts sends decoded mono audio at 24 kHz).
import { analyse } from "./analysisCore";

self.onmessage = (e: MessageEvent<Float32Array>) => {
  const r = analyse(e.data);
  (self as unknown as Worker).postMessage(r, [r.levels.buffer, r.spec.buffer]);
};
