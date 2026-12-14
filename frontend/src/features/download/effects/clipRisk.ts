import type { EffectsState } from "@/stores/downloadEffects";

/** Above this estimated boost the mix likely goes past full scale (measured: +6 dB of boost peaks near 0 dBFS). */
export const CLIP_RISK_DB = 6;

/** Rough boost (dB) in the loudest region: the larger of two neighbouring bands, plus Sub-bass and Air.
 *  Only matters with Loudness off. */
export function boostEstimate(e: EffectsState): number {
  if (!e.groupOn.tone) return 0;
  const low = Math.max(e.eqLow, e.eqLowmid) + (e.sub / 100) * 6;
  const mid = Math.max(e.eqMid, e.eqPresence);
  const high = e.eqHigh + (e.air / 100) * 4;
  return Math.max(0, low, mid, high);
}

export const clipRisk = (e: EffectsState) => !e.normalize && boostEstimate(e) > CLIP_RISK_DB;
