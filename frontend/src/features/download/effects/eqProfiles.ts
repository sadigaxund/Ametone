// Tone EQ: five bands (fx_chain.EQ_BANDS) and the profiles that set them. A profile only sets the sliders; after
// that the sliders are the sound (nothing stacks on top). Sub-bass and Air are part of a profile too.
import type { EffectsState } from "@/stores/downloadEffects";
import { useFxPresets } from "@/stores/fxPresets";

export type BandKey = "eqLow" | "eqLowmid" | "eqMid" | "eqPresence" | "eqHigh";

/** The bands in order: store key, label, Fx field (fx_chain.EQ_BANDS: 60 Hz, 250 Hz, 1 kHz, 3 kHz, 12 kHz). */
export const BANDS: { key: BandKey; label: string; hint: string; fx: string }[] = [
  { key: "eqLow", label: "Low", hint: "60 Hz: kick and bass weight", fx: "eq_low" },
  { key: "eqLowmid", label: "Low-mid", hint: "250 Hz: body and boom", fx: "eq_lowmid" },
  { key: "eqMid", label: "Mid", hint: "1 kHz: the core of most instruments", fx: "eq_mid" },
  { key: "eqPresence", label: "Presence", hint: "3 kHz: voice clarity and attack", fx: "eq_presence" },
  { key: "eqHigh", label: "High", hint: "12 kHz: shine and cymbals", fx: "eq_high" },
];

export interface EqProfile {
  name: string;
  /** Gain per band in dB, in BANDS order. */
  bands: number[];
  sub?: number;
  air?: number;
}

/** Built-ins, from the older single-curve presets (youtube_downloader.EQ_PRESETS) moved onto the five bands. */
export const BUILTIN_EQ: EqProfile[] = [
  { name: "Classical", bands: [8, 0, 0, 0, 6] },
  { name: "Electronic", bands: [10, 0, 0, 0, 8] },
  { name: "Rock", bands: [6, 0, -4, 0, 6] },
  { name: "Pop", bands: [-2, 0, 4, 0, -2] },
  { name: "Jazz", bands: [5, 0, -2, 0, 3] },
  { name: "Acoustic", bands: [3, 0, 2, 0, 5] },
  { name: "Bass Boost", bands: [10, 0, 0, 0, 0] },
  { name: "Treble Boost", bands: [0, 0, 0, 0, 10] },
  { name: "Podcast", bands: [0, -6, 0, 8, 0] },
  { name: "Lo-Fi", bands: [-12, -6, 0, 0, -12] },
];

type ToneValues = Pick<EffectsState, BandKey | "sub" | "air" | "eqProfile">;

/** The Tone values a profile sets (null: Off, everything flat). */
export function profileValues(p: EqProfile | null): ToneValues {
  const v = Object.fromEntries(BANDS.map((b, i) => [b.key, p?.bands[i] ?? 0])) as Pick<EffectsState, BandKey>;
  return { ...v, sub: p?.sub ?? 0, air: p?.air ?? 0, eqProfile: p?.name ?? "" };
}

export const findProfile = (name: string, list: EqProfile[]) => (name ? list.find((p) => p.name === name) ?? null : null);

/** What a Tone slider resets to: the picked profile's value, else flat. */
export function toneTarget(e: EffectsState, key: BandKey | "sub" | "air", list: EqProfile[]): number {
  return profileValues(findProfile(e.eqProfile, list))[key];
}

/** The sliders no longer match the picked profile (the chooser marks this with a dot). */
export function toneChanged(e: EffectsState, list: EqProfile[]): boolean {
  const t = profileValues(findProfile(e.eqProfile, list));
  return ([...BANDS.map((b) => b.key), "sub", "air"] as const).some((k) => e[k] !== t[k]);
}

export const bandsFlat = (e: EffectsState) => BANDS.every((b) => e[b.key] === 0);

/** Every profile: yours first, then the built-ins. */
export const allProfiles = (): EqProfile[] => [...useFxPresets.getState().doc.eq, ...BUILTIN_EQ];

/** Pill text: the profile's name when the sliders match it, one changed band by name ("High +3 dB"), else "EQ: Custom". */
export const toneLabel = (e: EffectsState) => {
  const list = allProfiles();
  if (e.eqProfile && findProfile(e.eqProfile, list) && !toneChanged(e, list)) return `EQ: ${e.eqProfile}`;
  const moved = BANDS.filter((b) => e[b.key] !== 0);
  if (moved.length === 1) return `${moved[0]!.label} ${e[moved[0]!.key] > 0 ? "+" : ""}${e[moved[0]!.key]} dB`;
  return "EQ: Custom";
};
