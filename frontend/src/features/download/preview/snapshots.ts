import { snapshotKey, useMixer, type FxParams } from "@/stores/mixerStore";

/** Loudness target to a friendly word (the UI never shows LUFS numbers). */
const LOUD_LABEL: Record<string, string> = { "-12": "Loud", "-16": "Normal", "-23": "Quiet" };
const LEVEL_LABEL: Record<string, string> = { "1": "Lo", "1.0": "Lo", "1.5": "Md", "2": "Hi", "2.0": "Hi" };

/** Pill texts for one mix: `Original` | `EQ x`, `Cmp x`, `<mode> Lo|Md|Hi`, loudness word | `Dry`. */
export function snapParts(p: FxParams): string[] {
  if (p.original) return ["Original"];
  const lvl = LEVEL_LABEL[String(p.enhance_intensity)] ?? "";
  const bits: string[] = [];
  if (p.eq_preset) bits.push(`EQ ${p.eq_preset}`);
  if (p.mbc_preset) bits.push(`Cmp ${p.mbc_preset}`);
  if (p.enhance_mode) bits.push(p.enhance_mode + (lvl ? ` ${lvl}` : ""));
  if (p.normalize) bits.push(LOUD_LABEL[String(p.normalize_i)] ?? `Norm ${p.normalize_i}`);
  return bits.length ? bits : ["Dry"];
}

export const snapLabel = (p: FxParams) => [...snapParts(p), ...(p.quality === "fast" ? ["Fast"] : [])].join(" · ");

/** Remember this combo (sets it active). */
export function recordSnapshot(p: FxParams) {
  useMixer.getState().record(snapshotKey(p), p, snapLabel(p));
}
