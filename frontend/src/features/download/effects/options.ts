export interface Option {
  value: string;
  label: string;
  /** One muted line shown under the label in the dropdown list. */
  hint?: string;
}

export const LOUDNESS: Option[] = [
  { value: "-12", label: "Loud" },
  { value: "-16", label: "Normal" },
  { value: "-23", label: "Quiet" },
];

export const EQ_PRESETS: Option[] = [
  "Classical", "Electronic", "Rock", "Pop", "Jazz", "Acoustic", "Bass Boost", "Treble Boost", "Podcast", "Lo-Fi",
].map((v) => ({ value: v, label: v }));

export const ENHANCE_MODES: Option[] = [
  { value: "", label: "Off" },
  { value: "Restore", label: "Restore", hint: "Brings back lost highs" },
  { value: "Vocal", label: "Vocal Clarity", hint: "Clearer voices" },
  { value: "Crisp", label: "Crisp / Air", hint: "More top-end sparkle" },
  { value: "Warmth", label: "Warmth / De-harsh", hint: "Smoother, less harsh" },
];

export const ENHANCE_INTENSITY: Option[] = [
  { value: "1.0", label: "Low" },
  { value: "1.5", label: "Mid" },
  { value: "2.0", label: "High" },
];

export const SILENCE_THRESHOLDS: Option[] = ["-20", "-21", "-22", "-23", "-24", "-25", "-30", "-40", "-50"].map((v) => ({
  value: v,
  label: `${v} dB`,
}));

export const FAST_HINT = "Faster 128k MP3 previews. Export is unaffected.";
export const TURBO_HINT = "Cache lossless steps to re-render faster.";
