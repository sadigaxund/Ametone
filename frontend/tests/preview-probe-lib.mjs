// Helper for preview-click-probe.mjs: a click-track WAV, the page-side recorder (injected before the app loads) and
// the analysis. The recorder wraps window.AudioContext so everything the page plays also goes through a worklet that
// records the output samples with their frame numbers; analyze() then finds the clicks (one every 250 ms) and
// reports their spacing (slip), the longest silence (dropout) and gaps between recorded blocks.
import fs from "node:fs";

/** A mono 16-bit WAV: a quiet 330 Hz tone with a sharp click every 250 ms (the probe measures click spacing). */
export function makeClickTrack(file, seconds = 120, rate = 48000) {
  const n = seconds * rate, buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  const every = rate / 4, width = Math.round(rate * 0.002);
  for (let i = 0; i < n; i++) {
    let v = 0.12 * Math.sin((2 * Math.PI * 330 * i) / rate);
    if (i % every < width) v = 0.9 * Math.sin((Math.PI * (i % every)) / width);
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(file, buf);
}

const INIT = () => {
  const P = (window.__probe = { chunks2: [], pending: [], els: [], ev: [], chunks: [], marks: [], t0: performance.now() });
  // The app owns several AudioContexts (the preview's, the library player's, Background Sound); each one is recorded
  // on its own and the one that carried sound is the preview's (the page under test plays only through it).
  const all = [];

  const energy = (e) => e.chunks.slice(-200).reduce((a, c) => a + c.d.reduce((m, v) => Math.max(m, Math.abs(v)), 0), 0);
  const live = () => { let best = null; for (const e of all) if (!best || energy(e) > energy(best)) best = e; return best; };
  const WORKLET = `class R extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(4096);this.n=0;this.f=0;}
process(i){const c=i[0];if(!c||!c[0])return true;const l=c[0],r=c[1]||c[0];for(let k=0;k<l.length;k++){this.b[this.n++]=(l[k]+r[k])*0.5;
if(this.n===4096){const d=this.b;this.port.postMessage({f:currentFrame-4096+k+1,d},[d.buffer]);this.b=new Float32Array(4096);this.n=0;}}return true;}}
registerProcessor('rec',R);
class R2 extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(8192);this.n=0;}
process(i){const a=i[0],b=i[1];if(!a||!a[0])return true;for(let k=0;k<a[0].length;k++){this.b[this.n++]=a[0][k];this.b[this.n++]=(b&&b[0])?b[0][k]:0;if(this.n===8192){this.port.postMessage({f:currentFrame-4096+k+1,d:this.b},[this.b.buffer]);this.b=new Float32Array(8192);this.n=0;}}return true;}}
registerProcessor('rec2',R2);`;
  const key = (el) => { try { const u = new URL(el.src); return decodeURIComponent(u.search.replace(/.*?(eq_preset=[^&]*).*?(quality=[^&]*).*/, "$1&$2")); } catch { return el.src; } };
  const OrigCtx = window.AudioContext;
  window.AudioContext = function (...a) {
    const c = new OrigCtx(...a);
    const rec = { c, chunks: [] }; all.push(rec);
    const bus = c.createGain(); bus.connect(OrigCtx.prototype.__lookupGetter__ ? Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "destination").get.call(c) : c.destination);
    Object.defineProperty(c, "destination", { value: bus });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    c.audioWorklet.addModule(url).then(() => {
      const n = new AudioWorkletNode(c, "rec", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      n.port.onmessage = (e) => rec.chunks.push(e.data);
      const z = c.createGain(); z.gain.value = 0;
      bus.connect(n); n.connect(z); z.connect(Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "destination").get.call(c)); P.ready = true;
    });
    return c;
  };
  window.AudioContext.prototype = OrigCtx.prototype;
  P.key = key;
  P.mark = (name) => { const t = (live() ?? all[all.length - 1]).c.currentTime; P.marks.push({ name, t: performance.now(), ctxT: t }); return t; };
  P.reset = () => { for (const e of all) e.chunks.length = 0; P.chunks2.length = 0; P.ev.length = 0; P.marks.length = 0; };
  // Analyse the recording between ctx seconds [a,b], skipping [[s,e],...]
  P.analyze = (a, b, skip = []) => {
    const cur = live();
    if (!cur) return { error: "no audio" };
    const sr = cur.c.sampleRate;
    const cs = cur.chunks.slice().sort((x, y) => x.f - y.f);
    if (!cs.length) return { error: "no audio" };
    const f0 = cs[0].f; let gaps = 0, exp = f0;
    const total = cs[cs.length - 1].f + cs[cs.length - 1].d.length - f0;
    const x = new Float32Array(total);
    for (const c of cs) { if (c.f !== exp) gaps++; x.set(c.d, c.f - f0); exp = c.f + c.d.length; }
    const t0f = f0 / sr; // ctx time of x[0]
    const i0 = Math.max(0, Math.round((a - t0f) * sr)), i1 = Math.min(total, Math.round((b - t0f) * sr));
    const inSkip = (t) => skip.some(([s, e]) => t >= s && t <= e);
    // window peak median -> tone level
    const W = Math.round(0.005 * sr); const pk = [];
    for (let i = i0; i + W < i1; i += W) { let m = 0; for (let k = i; k < i + W; k++) { const v = Math.abs(x[k]); if (v > m) m = v; } pk.push(m); }
    pk.sort((p, q) => p - q); const tone = pk[Math.floor(pk.length / 2)] || 0, thr = Math.max(tone * 2.2, 0.05);
    const clicks = []; let last = -1e9;
    for (let i = i0; i < i1; i++) if (Math.abs(x[i]) > thr && (i - last) / sr > 0.1) { clicks.push(+(t0f + i / sr).toFixed(4)); last = i; }
    const iv = []; let maxDev = 0; const bad = [];
    for (let k = 1; k < clicks.length; k++) {
      if (inSkip(clicks[k]) || inSkip(clicks[k - 1])) continue;
      const d = (clicks[k] - clicks[k - 1]) * 1000; iv.push(d); const dev = Math.abs(d - 250);
      if (dev > maxDev) maxDev = dev; if (dev > 5) bad.push({ at: clicks[k], ms: +d.toFixed(1) });
    }
    // sliding 5 ms RMS, hop 0.5 ms
    const cum = new Float64Array(total + 1); for (let i = 0; i < total; i++) cum[i + 1] = cum[i] + x[i] * x[i];
    const hop = Math.round(0.0005 * sr), rms = [], at = [];
    for (let i = i0; i + W < i1; i += hop) { rms.push(Math.sqrt((cum[i + W] - cum[i]) / W)); at.push(t0f + i / sr); }
    const sorted = rms.slice().sort((p, q) => p - q); const med = sorted[Math.floor(sorted.length / 2)] || 0;
    let run = 0, best = 0, bestAt = 0;
    for (let k = 0; k < rms.length; k++) {
      if (!inSkip(at[k] + 0.0025) && rms[k] < 0.3 * med) { run++; if (run > best) { best = run; bestAt = at[k]; } } else run = 0;
    }
    const dropoutMs = best > 0 ? +(best * 0.5 + 4.5).toFixed(1) : 0;
    return { sr, n: clicks.length, maxDevMs: +maxDev.toFixed(2), bad, dropoutMs, dropoutAt: +bestAt.toFixed(3), tone: +tone.toFixed(3), medRms: +med.toFixed(4), blockGaps: gaps, minIv: iv.length ? +Math.min(...iv).toFixed(1) : null, maxIv: iv.length ? +Math.max(...iv).toFixed(1) : null, clicks };
  };
};

export { INIT };
