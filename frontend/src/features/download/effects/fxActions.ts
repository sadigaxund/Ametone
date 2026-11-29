import { EFFECT_DEFAULTS, STYLE_KEYS, useEffects, type EffectsState, type FxGroup } from "@/stores/downloadEffects";
import { onEffectChange } from "../preview/controller";

/** Set controls only (a slider mid-drag: the label updates, the playing mix does not). */
export function setFx(p: Partial<EffectsState>) {
  useEffects.getState().patch(p);
}

/** Set controls, then blend the new mix in at the playhead. */
export function changeFx(p: Partial<EffectsState>) {
  setFx(p);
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
export function turnAllOff() {
  changeFx(defaultsOf(...STYLE_KEYS, "enhanceMode", "denoise", "deess"));
}
