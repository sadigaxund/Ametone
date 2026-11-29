import type { EffectsState } from "@/stores/downloadEffects";

/** Peak gain (dB) of each EQ preset in three regions: low (<= 200 Hz), mid (1-3 kHz), high (>= 8 kHz).
 * Read off EQ_PRESETS in youtube_downloader.py; keep in step with it. */
const PRESET_BANDS: Record<string, [number, number, number]> = {
  Classical: [8, 0, 6], Electronic: [10, 0, 8], Podcast: [-6, 8, 0], "Bass Boost": [10, 0, 0], "Treble Boost": [0, 0, 10],
  Rock: [6, -4, 6], Pop: [-2, 4, -2], Jazz: [5, -2, 3], Acoustic: [3, 2, 5], "Lo-Fi": [-6, 0, -6],
};
/** Above this estimated boost the mix likely goes past full scale (measured: +6 dB of boost peaks near 0 dBFS). */
export const CLIP_RISK_DB = 6;

/**
 * Rough boost (dB) in the loudest frequency region: boosts in the same region add up (a bass preset plus the Bass
 * slider), boosts in different regions do not. Only matters while Loudness is off: the loudness stage turns the
 * level down first.
 */
export function boostEstimate(e: EffectsState): number {
  if (e.original || !e.groupOn.tone) return 0;
  const bands = e.eqOn ? PRESET_BANDS[e.eqPreset] : undefined;
  const p = bands ? bands.map((g) => (g * e.eqAmount) / 100) : [0, 0, 0];
  const low = (p[0] ?? 0) + e.bass + (e.sub / 100) * 6;
  const mid = (p[1] ?? 0) + e.mid;
  const high = (p[2] ?? 0) + e.treble + (e.air / 100) * 4;
  return Math.max(0, low, mid, high);
}

export const clipRisk = (e: EffectsState) => !e.normalize && boostEstimate(e) > CLIP_RISK_DB;
