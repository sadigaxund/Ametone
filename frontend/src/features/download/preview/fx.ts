import { withQuery } from "@/api/client";
import { useEffects } from "@/stores/downloadEffects";
import { useSource } from "@/stores/downloadSource";
import type { FxParams } from "@/stores/mixerStore";

/** Effect set sent to /stream (no range/silence: those are export-only). */
export function effectParams(): FxParams {
  const e = useEffects.getState();
  const eq = e.eqOn ? e.eqPreset : "";
  const enh = e.enhanceMode;
  // No EQ/enhance/normalize is acoustically "Original"; collapse so untoggling
  // Original before adding any FX does not spawn a redundant "Dry" mix.
  const anyFx = !!eq || !!enh || e.normalize;
  return {
    eq_preset: eq,
    mbc_preset: "", // no Compression control (plan T1); the backend contract stays unchanged
    enhance_mode: enh,
    enhance_intensity: e.enhanceIntensity,
    normalize: e.normalize,
    normalize_i: e.normalizeI,
    original: e.original || !anyFx,
    quality: e.fastPreview ? "fast" : "hq",
  };
}

/** `source_id` for uploads, otherwise the YouTube `url`. */
export function sourceParam(): { source_id: string } | { url: string } {
  const s = useSource.getState();
  return s.sourceId ? { source_id: s.sourceId } : { url: s.urlText.trim() };
}

/** `/stream?...` for one effect set; param order matches the old UI so URLs compare equal. */
export function previewUrlFrom(p: FxParams): string {
  const e = useEffects.getState();
  return withQuery("/stream", {
    eq_preset: p.eq_preset || "",
    mbc_preset: p.mbc_preset || "",
    enhance_mode: p.enhance_mode || "",
    enhance_intensity: p.enhance_intensity,
    normalize: p.normalize,
    normalize_i: p.normalize_i,
    original: p.original,
    turbo: e.turbo,
    quality: p.quality === "fast" ? "fast" : "hq",
    ...sourceParam(),
  });
}
