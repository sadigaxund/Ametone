// Runs the music analysis off the page's thread (analyse.ts): the whole decoded file (mono at 24 kHz) at once, or
// pieces of 16-bit mono from the app's decoder, then "end".
import { Analyser, analyse, type CoreResult } from "./analysisCore";

export type ToAnalyse = Float32Array | { piece: Int16Array } | { end: true };

let pieces: Analyser | null = null;
const reply = (r: CoreResult) => (self as unknown as Worker).postMessage(r, [r.levels.buffer, r.spec.buffer]);

self.onmessage = (e: MessageEvent<ToAnalyse>) => {
  const m = e.data;
  if (m instanceof Float32Array) return reply(analyse(m));
  if ("piece" in m) {
    pieces ??= new Analyser();
    pieces.push(Float32Array.from(m.piece, (v) => v / 32768));
    return;
  }
  reply((pieces ?? new Analyser()).finish());
  pieces = null;
};
