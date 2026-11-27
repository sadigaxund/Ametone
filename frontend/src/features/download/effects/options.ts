export interface Option {
  value: string;
  label: string;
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
  { value: "Restore", label: "Restore" },
  { value: "Vocal", label: "Vocal Clarity" },
  { value: "Crisp", label: "Crisp / Air" },
  { value: "Warmth", label: "Warmth / De-harsh" },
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

export const ENHANCE_HINT =
  "Pick one enhancement character. Restore: recover highs lost to YouTube's compression. Vocal Clarity: presence lift + de-mud for clearer vocals. Crisp/Air: stronger top-end sparkle. Warmth/De-harsh: low-mid warmth + tame harshness. All mono-safe.";
export const FAST_HINT =
  "Render previews as small 128k MP3s instead of lossless FLAC — faster to produce, lower fidelity. Final export quality is unaffected.";
export const TURBO_HINT =
  "Cache lossless intermediates so re-rendering similar mixes is faster (uses disk). Not an audio effect.";
