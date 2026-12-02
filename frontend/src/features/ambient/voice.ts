// The audio graph of Background Sound: one AudioContext at 32 kHz (rain loses nothing that matters and the decoded
// loops take a third less memory), a master gain (the volume) and an analyser for the cards' meters. A voice is one
// playing mix: its beds looping and its events firing, all through one gain so mixes can crossfade.
import type { Mix } from "./mixes";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let analyser: AnalyserNode | null = null;

export function audio() {
  if (!ctx) {
    ctx = new AudioContext({ sampleRate: 32000, latencyHint: "playback" });
    master = ctx.createGain();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    master.connect(analyser);
    analyser.connect(ctx.destination);
  }
  return { ctx, master: master!, analyser: analyser! };
}
export const analyserNode = () => analyser;

// Dev server only: when this file is swapped in place, close the old graph, or its sound would play on unreachable.
if (import.meta.hot) import.meta.hot.dispose(() => void ctx?.close().catch(() => {}));

/** Let the output go while nothing plays: an idle running context kept a second audio stream open beside the music
 *  (in Firefox that made every track start stall longer). The next start resumes it. */
export function restOutput() {
  if (ctx && ctx.state === "running") void ctx.suspend().catch(() => {});
}

// Decoded loops of the mixes in use; the rest are let go (a 90 s stereo loop is about 23 MB decoded).
const buffers = new Map<string, Promise<AudioBuffer>>();
function buffer(file: string): Promise<AudioBuffer> {
  let p = buffers.get(file);
  if (!p) {
    p = fetch(`/ambient/${file}.ogg`)
      .then((r) => {
        if (!r.ok) throw new Error(`${file}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((a) => audio().ctx.decodeAudioData(a));
    p.catch(() => buffers.delete(file));
    buffers.set(file, p);
  }
  return p;
}
export function keepOnly(mixes: (Mix | undefined)[]) {
  const keep = new Set(mixes.flatMap((m) => (m ? [...m.beds.map(([f]) => f), ...m.events.flatMap((e) => e.files)] : [])));
  for (const f of buffers.keys()) if (!keep.has(f)) buffers.delete(f);
}

export interface Voice {
  mix: Mix;
  gain: GainNode;
  stop(fadeSeconds: number): void;
}

function ramp(p: AudioParam, to: number, seconds: number) {
  const now = audio().ctx.currentTime;
  p.cancelScheduledValues(now);
  p.setValueAtTime(p.value, now);
  p.linearRampToValueAtTime(to, now + seconds);
}

/** Start a mix silent, then fade it in over `fadeSeconds`. Resolves once its beds are loaded and playing. */
export async function startVoice(mix: Mix, fadeSeconds: number): Promise<Voice> {
  const { ctx, master } = audio();
  const beds = await Promise.all(mix.beds.map(([f]) => buffer(f)));
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(master);
  const sources: AudioScheduledSourceNode[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  let dead = false;
  mix.beds.forEach(([, level], i) => {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = beds[i]!;
    src.loop = true;
    g.gain.value = level;
    src.connect(g).connect(gain);
    src.start(0, Math.random() * beds[i]!.duration); // a different moment each time
    sources.push(src);
  });
  for (const ev of mix.events) {
    const fire = async () => {
      const b = await buffer(ev.files[Math.floor(Math.random() * ev.files.length)]!).catch(() => null);
      if (dead) return;
      if (b) {
        const src = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createStereoPanner();
        src.buffer = b;
        g.gain.value = ev.level * (0.7 + Math.random() * 0.3);
        pan.pan.value = ev.moving ? 0 : Math.random() * 1.4 - 0.7;
        src.connect(g).connect(pan).connect(gain);
        src.start();
        sources.push(src);
        src.onended = () => sources.splice(sources.indexOf(src), 1);
      }
      timers.push(setTimeout(fire, (ev.min + Math.random() * (ev.max - ev.min)) * 1000));
    };
    timers.push(setTimeout(fire, 1500 + Math.random() * Math.min(ev.min, 8) * 1000));
  }
  ramp(gain.gain, 1, fadeSeconds);
  return {
    mix,
    gain,
    stop(fade) {
      dead = true;
      timers.forEach(clearTimeout);
      ramp(gain.gain, 0, fade);
      setTimeout(() => {
        sources.forEach((s) => { try { s.stop(); } catch { /* already ended */ } });
        gain.disconnect();
      }, fade * 1000 + 200);
    },
  };
}

export function setVolume(v: number) {
  const { ctx, master } = audio();
  master.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
}
