import type { EffectsState } from "@/stores/downloadEffects";

/** Above this estimated boost the mix likely goes past full scale (measured: +6 dB of boost peaks near 0 dBFS). */
export const CLIP_RISK_DB = 6;

/**
 * Rough boost (dB) in the loudest frequency region: neighbouring bands overlap, so the larger of the two counts,
 * plus Sub-bass (low) and Air (high). Only matters while Loudness is off: the loudness stage turns the level down
 * first.
 */
export function boostEstimate(e: EffectsState): number {
  if (e.original || !e.groupOn.tone) return 0;
  const low = Math.max(e.eqLow, e.eqLowmid) + (e.sub / 100) * 6;
  const mid = Math.max(e.eqMid, e.eqPresence);
  const high = e.eqHigh + (e.air / 100) * 4;
  return Math.max(0, low, mid, high);
}

export const clipRisk = (e: EffectsState) => !e.normalize && boostEstimate(e) > CLIP_RISK_DB;
