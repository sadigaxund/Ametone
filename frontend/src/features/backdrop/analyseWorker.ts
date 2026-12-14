// Runs the music analysis off the page's thread (analyse.ts): the whole decoded file (mono at 24 kHz) at once, or
// pieces of 16-bit mono from the app's decoder, then "end".
import { Analyser, analyse, type CoreResult } from "./analysisCore";

/** The whole file (mono, or its channels to mix here), pieces from the app's decoder as base64 16-bit mono (decoded
 *  here, not on the page: on a phone that alone held the page up on every new track), then "end". */
export type ToAnalyse = Float32Array | { channels: Float32Array[] } | { piece64: string } | { end: true };

const mono = (chs: Float32Array[]) => {
  const out = new Float32Array(chs[0]?.length ?? 0);
  for (const d of chs) for (let i = 0; i < d.length; i++) out[i]! += d[i]! / chs.length;
  return out;
};
const pcm = (b64: string) => {
  const bin = atob(b64), n = bin.length >> 1, out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    out[i] = (v > 32767 ? v - 65536 : v) / 32768;
  }
  return out;
};

let pieces: Analyser | null = null;
const reply = (r: CoreResult) => (self as unknown as Worker).postMessage(r, [r.levels.buffer, r.spec.buffer]);

self.onmessage = (e: MessageEvent<ToAnalyse>) => {
  const m = e.data;
  if (m instanceof Float32Array) return reply(analyse(m));
  if ("channels" in m) return reply(analyse(mono(m.channels)));
  if ("piece64" in m) {
    pieces ??= new Analyser();
    pieces.push(pcm(m.piece64));
    return;
  }
  reply((pieces ?? new Analyser()).finish());
  pieces = null;
};
