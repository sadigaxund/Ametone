// The effects controls as the server's `Fx` (only what differs from "off"), honouring the group switches
// and Original. The same object identifies a mix: equal JSON = same mix.
import type { Fx, PreviewSource } from "@/api/preview";
import { useEffects, type EffectsState } from "@/stores/downloadEffects";
import { useSource } from "@/stores/downloadSource";

export function fxFrom(e: EffectsState): Fx {
  const on = e.groupOn;
  const fx: Fx = {};
  if (on.output) {
    if (!e.normalize) fx.normalize = false;
    else if (Number(e.normalizeI) !== -16) fx.normalize_i = Number(e.normalizeI);
    if (e.fadeIn) fx.fade_in = e.fadeIn;
    if (e.fadeOut) fx.fade_out = e.fadeOut;
  } else {
    fx.normalize = false;
  }
  if (e.original) return { ...fx, original: true };
  if (on.tone) {
    if (e.eqOn && e.eqPreset && e.eqAmount > 0) {
      fx.eq_preset = e.eqPreset;
      if (e.eqAmount !== 100) fx.eq_amount = e.eqAmount / 100;
    }
    if (e.bass) fx.bass = e.bass;
    if (e.mid) fx.mid = e.mid;
    if (e.treble) fx.treble = e.treble;
    if (e.sub) fx.sub = e.sub / 100;
    if (e.air) fx.air = e.air / 100;
  }
  if (on.enhance) {
    if (e.enhanceMode) {
      fx.enhance_mode = e.enhanceMode;
      if (Number(e.enhanceIntensity) !== 1.5) fx.enhance_intensity = Number(e.enhanceIntensity);
    }
    if (e.denoise) fx.denoise = true;
    if (e.deess) fx.deess = true;
  }
  if (on.space) {
    if (e.reverb && e.reverbWet > 0) {
      fx.reverb = e.reverb;
      fx.reverb_wet = e.reverbWet / 100;
    }
    if (e.echoMs) {
      fx.echo_ms = e.echoMs;
      fx.echo_decay = e.echoRepeats / 100;
    }
    if (e.distance) fx.distance = e.distance / 100;
    if (e.width !== 100) fx.width = e.width / 100;
    if (e.rotate) fx.rotate_hz = e.rotate;
    if (e.hp3d) fx.hp3d = true;
    if (e.crossfeed) fx.crossfeed = true;
  }
  if (on.speed) {
    if (e.speed !== 1) fx.speed = e.speed;
    if (e.tempo !== 1) fx.tempo = e.tempo;
    if (e.key) fx.key = e.key;
  }
  if (on.output) {
    if (e.balance) fx.balance = e.balance / 100;
    if (e.mono) fx.width = 0;
  }
  return fx;
}

export const currentFx = () => fxFrom(useEffects.getState());

/** `source_id` for uploads, otherwise the YouTube `url`. */
export function sourceParam(): PreviewSource & ({ source_id: string } | { url: string }) {
  const s = useSource.getState();
  return s.sourceId ? { source_id: s.sourceId } : { url: s.url };
}

/** Identity of what the player fetches: source + settings (fades included: the server applies them per segment). */
export const mixId = (src: PreviewSource, fx: Fx) => `${src.source_id ?? src.url}|${JSON.stringify(fx)}`;
