// The Looks row: built-in Looks (style tabs only) and your saved ones (every tab), in your order.
import type { FxPresetsDoc } from "@/api";
import { ALL_KEYS, EFFECT_DEFAULTS, LOOKS, STYLE_KEYS, type EffectsState, type LookValues } from "@/stores/downloadEffects";

export interface LookItem {
  name: string;
  values: LookValues;
  /** Yours (saved): keeps every tab. Built-in: keeps the style tabs only. */
  mine: boolean;
  hidden: boolean;
}

/** Every Look in row order, hidden ones included: the saved order first, then yours (newest first), then built-ins. */
export function orderedLooks(doc: FxPresetsDoc): LookItem[] {
  const hidden = new Set(doc.looks_hidden);
  const all: LookItem[] = [
    ...doc.looks.map((l) => ({ name: l.name, values: l.values as LookValues, mine: true, hidden: false })),
    ...LOOKS.map((l) => ({ name: l.name, values: l.values, mine: false, hidden: hidden.has(l.name) })),
  ];
  const at = new Map(doc.looks_order.map((n, i) => [n, i]));
  return all
    .map((l, i) => ({ l, i }))
    .sort((a, b) => (at.get(a.l.name) ?? 1e6 + a.i) - (at.get(b.l.name) ?? 1e6 + b.i))
    .map(({ l }) => l);
}

export const lookKeys = (l: LookItem) => (l.mine ? ALL_KEYS : STYLE_KEYS);

/** The chip shows pressed while the current settings are exactly this Look. */
export function lookMatches(e: EffectsState, l: LookItem): boolean {
  return !e.original && lookKeys(l).every((k) => e[k] === (l.values[k] ?? EFFECT_DEFAULTS[k]));
}

/** The current settings of every tab, only what differs from the defaults (what a saved Look stores). */
export function captureLook(e: EffectsState): LookValues {
  const out: Record<string, unknown> = {};
  for (const k of ALL_KEYS) if (e[k] !== EFFECT_DEFAULTS[k]) out[k] = e[k];
  return out as LookValues;
}

/** Names are unique across yours and the built-ins, ignoring case. */
export const nameTaken = (doc: FxPresetsDoc, name: string, except?: string) =>
  orderedLooks(doc).some((l) => l.name.toLowerCase() === name.toLowerCase() && l.name !== except);

export const tidyName = (s: string) => s.trim().replace(/\s+/g, " ");
