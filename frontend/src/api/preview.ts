// One-clock preview API (AGENTS.md "Preview playback rules"): mixes are served as 2 s segments of lazily
// rendered chunks. `fx` is the JSON of the server's fx_chain.Fx (only non-default values are sent).
import { apiGet, apiPost, withQuery } from "./client";

export interface PreviewSource {
  url?: string;
  source_id?: string;
}

/** Effect settings, named as the server's `Fx` fields. Missing = off / default. */
export interface Fx {
  original?: boolean;
  eq_low?: number;
  eq_lowmid?: number;
  eq_mid?: number;
  eq_presence?: number;
  eq_high?: number;
  sub?: number;
  air?: number;
  mbc_preset?: string;
  enhance_mode?: string;
  enhance_intensity?: number;
  denoise?: boolean;
  deess?: boolean;
  reverb?: string;
  reverb_wet?: number;
  echo_ms?: number;
  echo_decay?: number;
  distance?: number;
  width?: number;
  rotate_hz?: number;
  hp3d?: boolean;
  crossfeed?: boolean;
  speed?: number;
  tempo?: number;
  key?: number;
  balance?: number;
  normalize?: boolean;
  normalize_i?: number;
  fade_in?: number;
  fade_out?: number;
}

export interface MixInfo {
  samples: number;
  sample_rate: number;
  seconds: number;
  /** Song seconds per mix second (speed x tempo). */
  eff: number;
  segment_seconds: number;
  chunk_seconds: number;
  /** Chunks already rendered. */
  ready: number[];
  key: string;
  headphone_3d: boolean;
}

const q = (src: PreviewSource, fx: Fx) => ({ ...src, fx: JSON.stringify(fx) });

export const getMixInfo = (src: PreviewSource, fx: Fx, signal?: AbortSignal) =>
  apiGet<MixInfo>(withQuery("/preview/info", q(src, fx)), { signal, patient: true });

/** The source's loudness (dBFS every 50 ms): the preview's Before bars. */
export const getSourceEnvelope = (src: PreviewSource) => apiGet<{ hz: number; db: number[] }>(withQuery("/preview/envelope", { ...src }), { patient: true });

export const focusMix = (src: PreviewSource, fx: Fx) => apiPost<{ ok: boolean }>(withQuery("/preview/focus", q(src, fx)));

/** URL of segment `i`; `start`/`end` (song seconds) place the fades. */
export const segmentUrl = (src: PreviewSource, fx: Fx, i: number, range: { start: number; end: number }, prefetch = false) =>
  withQuery("/preview/segment", { ...q(src, fx), i, start: range.start, end: range.end, ...(prefetch ? { prefetch: true } : {}) });
