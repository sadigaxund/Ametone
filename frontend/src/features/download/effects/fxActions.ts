import { EFFECT_DEFAULTS, FX_GROUPS, STYLE_KEYS, useEffects, type EffectsState, type FxGroup } from "@/stores/downloadEffects";
import { onEffectChange } from "../preview/controller";
import { groupHasSettings } from "./pills";

/** Set controls only (a slider mid-drag: the label updates, the playing mix does not). */
export function setFx(p: Partial<EffectsState>) {
  useEffects.getState().patch(p);
}

/** Set controls, then blend the new mix in at the playhead. */
export function changeFx(p: Partial<EffectsState>) {
  setFx(p);
  // A group left with nothing set is back "on", so setting something in it later is heard right away.
  const s = useEffects.getState();
  for (const g of FX_GROUPS) if (!s.groupOn[g] && !groupHasSettings(s, g)) s.setGroupOn(g, true);
  onEffectChange();
}

export function setOriginal(on: boolean) {
  // Settings stay in the store: fxFrom honours `original`.
  changeFx({ original: on });
}

export function setGroup(g: FxGroup, on: boolean) {
  useEffects.getState().setGroupOn(g, on);
  onEffectChange();
}

/** The values that put these keys back to "off". */
export function defaultsOf(...keys: (keyof EffectsState)[]): Partial<EffectsState> {
  return Object.fromEntries(keys.map((k) => [k, EFFECT_DEFAULTS[k]]));
}

/** Every style effect plus enhance/denoise/de-ess back to off (Output is left alone). */
/** A full reset: every effect back to its default and every group switched back on (an off group with nothing set
 * would otherwise stay disabled with no mark on its tab to turn it on). */
export function turnAllOff() {
  changeFx({ ...defaultsOf(...STYLE_KEYS, "enhanceMode", "denoise", "deess"), groupOn: { ...EFFECT_DEFAULTS.groupOn } });
}
