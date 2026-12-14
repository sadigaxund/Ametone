// The library editor uses Import's effects card (one store, one set of controls). While the editor's Effects tab is
// open, Import's settings are set aside and the track's own effects fill the card; leaving puts Import's back.
// Changes in the editor never reach Import's preview (setPreviewHold).
import type { TrackEffects } from "@/api";
import { setPreviewHold } from "@/features/download/preview/controller";
import { BANDS } from "@/features/download/effects/eqProfiles";
import { ENHANCE_INTENSITY } from "@/features/download/effects/options";
import { EFFECT_DEFAULTS, useEffects, type EffectsState } from "@/stores/downloadEffects";

type SavedFx = Record<string, unknown>;
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/** The Strength button for a saved number (1 is "1.0"). An Enhance kind saved without one is Mid, the value both sides
 *  leave out (mixFx.ts, Fx.render_dict). */
const strengthOf = (v: unknown): string => {
  const n = v == null ? 1.5 : Number(v);
  return ENHANCE_INTENSITY.find((o) => Number(o.value) === n)?.value ?? String(v);
};

/** The card's controls for a saved effect set: the inverse of mixFx.fxFrom (the server's Fx names and units). */
export function stateFromFx(fx: SavedFx): EffectsState {
  const s: EffectsState = { ...EFFECT_DEFAULTS, groupOn: { ...EFFECT_DEFAULTS.groupOn } };
  for (const b of BANDS) s[b.key] = num(fx[b.fx], 0);
  s.sub = Math.round(num(fx.sub, 0) * 100);
  s.air = Math.round(num(fx.air, 0) * 100);
  s.enhanceMode = typeof fx.enhance_mode === "string" ? fx.enhance_mode : "";
  if (s.enhanceMode) s.enhanceIntensity = strengthOf(fx.enhance_intensity);
  s.denoise = fx.denoise === true;
  s.deess = fx.deess === true;
  s.reverb = typeof fx.reverb === "string" ? fx.reverb : "";
  if (s.reverb) s.reverbWet = Math.round(num(fx.reverb_wet, 0.3) * 100);
  s.echoMs = num(fx.echo_ms, 0);
  if (s.echoMs) s.echoRepeats = Math.round(num(fx.echo_decay, 0.4) * 100);
  s.distance = Math.round(num(fx.distance, 0) * 100);
  const width = num(fx.width, 1);
  if (width === 0) s.mono = true;
  else s.width = Math.round(width * 100);
  s.rotate = num(fx.rotate_hz, 0);
  s.hp3d = fx.hp3d === true;
  s.crossfeed = fx.crossfeed === true;
  s.speed = num(fx.speed, 1);
  s.speedPick = s.speed;
  s.tempo = num(fx.tempo, 1);
  s.key = num(fx.key, 0);
  s.normalize = fx.normalize !== false;
  if (fx.normalize_i != null) s.normalizeI = String(fx.normalize_i);
  s.fadeIn = num(fx.fade_in, 0);
  s.fadeOut = num(fx.fade_out, 0);
  s.balance = Math.round(num(fx.balance, 0) * 100);
  return s;
}

/** A track's saved effects as card controls: the full set when it was saved with the card, else the old fields. */
export function stateFromTrack(eff: TrackEffects | undefined): EffectsState {
  const e = (eff ?? {}) as TrackEffects & { fx?: SavedFx };
  if (e.fx) return stateFromFx(e.fx);
  const s: EffectsState = { ...EFFECT_DEFAULTS, groupOn: { ...EFFECT_DEFAULTS.groupOn } };
  s.enhanceMode = e.enhance_mode || "";
  if (s.enhanceMode) s.enhanceIntensity = strengthOf(e.enhance_intensity);
  s.normalize = e.normalize !== false;
  if (e.normalize_i != null) s.normalizeI = String(e.normalize_i);
  return s;
}

let importSet: EffectsState | null = null;

const snapshot = (): EffectsState => {
  const all = useEffects.getState() as unknown as Record<string, unknown>;
  return Object.fromEntries(Object.keys(EFFECT_DEFAULTS).map((k) => [k, all[k]])) as unknown as EffectsState;
};

/** The editor's Effects tab opens: keep Import's settings aside, show the track's. */
export function borrowEffects(track: EffectsState) {
  if (!importSet) importSet = snapshot();
  setPreviewHold(true);
  useEffects.getState().patch(track);
}

/** The tab closes: Import gets its own settings back. Returns the editor's settings as they were (its draft). */
export function returnEffects(): EffectsState {
  const editor = snapshot();
  if (importSet) useEffects.getState().patch(importSet);
  importSet = null;
  setPreviewHold(false);
  return editor;
}
