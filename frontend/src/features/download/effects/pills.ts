import { EFFECT_DEFAULTS, type EffectsState } from "@/stores/downloadEffects";
import { defaultsOf } from "./fxActions";
import { balanceText, signed, times } from "./fmt";
import { ENHANCE_MODES } from "./options";

export interface Pill {
  id: string;
  text: string;
  /** What the x sets back (EFFECT_DEFAULTS values). */
  reset: Partial<EffectsState>;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One short pill per effect that currently changes the sound (groups that are switched off show none). */
export function activePills(e: EffectsState): Pill[] {
  if (e.original) return [];
  const out: Pill[] = [];
  const add = (id: string, text: string, ...keys: (keyof EffectsState)[]) => out.push({ id, text, reset: defaultsOf(...keys) });
  const on = e.groupOn;
  if (on.tone) {
    if (e.eqOn && e.eqPreset && e.eqAmount > 0) add("eq", `${e.eqPreset} ${e.eqAmount}%`, "eqOn");
    if (e.bass) add("bass", `Bass ${signed(e.bass)} dB`, "bass");
    if (e.mid) add("mid", `Mid ${signed(e.mid)} dB`, "mid");
    if (e.treble) add("treble", `Treble ${signed(e.treble)} dB`, "treble");
    if (e.sub) add("sub", `Sub-bass ${e.sub}%`, "sub");
    if (e.air) add("air", `Air ${e.air}%`, "air");
  }
  if (on.enhance) {
    const mode = ENHANCE_MODES.find((o) => o.value === e.enhanceMode)?.label;
    if (e.enhanceMode) add("enhance", `Enhance: ${mode}`, "enhanceMode");
    if (e.denoise) add("denoise", "Denoise", "denoise");
    if (e.deess) add("deess", "De-ess", "deess");
  }
  if (on.space) {
    if (e.reverb && e.reverbWet > 0) add("reverb", `${cap(e.reverb)} ${e.reverbWet}%`, "reverb");
    if (e.echoMs) add("echo", `Echo ${e.echoMs} ms`, "echoMs");
    if (e.distance) add("distance", `Distance ${e.distance}%`, "distance");
    if (e.width !== EFFECT_DEFAULTS.width) add("width", `Width ${e.width}%`, "width");
    if (e.rotate) add("rotate", "8D", "rotate");
    if (e.hp3d) add("hp3d", "Headphone 3D", "hp3d");
    if (e.crossfeed) add("crossfeed", "Crossfeed", "crossfeed");
  }
  if (on.speed) {
    if (e.speed !== 1) add("speed", times(e.speed), "speed");
    if (e.tempo !== 1) add("tempo", `Tempo ${times(e.tempo)}`, "tempo");
    if (e.key) add("key", `Key ${signed(e.key)}`, "key");
  }
  if (on.output) {
    if (e.fadeIn) add("fadeIn", `Fade in ${e.fadeIn} s`, "fadeIn");
    if (e.fadeOut) add("fadeOut", `Fade out ${e.fadeOut} s`, "fadeOut");
    if (e.balance) add("balance", `Balance ${balanceText(e.balance)}`, "balance");
    if (e.mono) add("mono", "Mono", "mono");
  }
  return out;
}

/** Does this group's own controls differ from "off"? (A tab dot, together with the group switch.) */
export function groupChanges(e: EffectsState, g: keyof EffectsState["groupOn"]): boolean {
  if (e.original || !e.groupOn[g]) return false;
  const ids = new Set(activePills(e).map((p) => p.id));
  const own: Record<typeof g, string[]> = {
    tone: ["eq", "bass", "mid", "treble", "sub", "air"],
    enhance: ["enhance", "denoise", "deess"],
    space: ["reverb", "echo", "distance", "width", "rotate", "hp3d", "crossfeed"],
    speed: ["speed", "tempo", "key"],
    output: ["fadeIn", "fadeOut", "balance", "mono"],
  };
  return own[g].some((i) => ids.has(i)) || (g === "output" && (!e.normalize || e.normalizeI !== EFFECT_DEFAULTS.normalizeI));
}

/**
 * Does the group have anything set, whether or not its switch is on? Drives the group switch: with nothing set
 * it shows off and disabled, so it never claims "on" while the group does nothing.
 */
export function groupHasSettings(e: EffectsState, g: keyof EffectsState["groupOn"]): boolean {
  const all = { tone: true, enhance: true, space: true, speed: true, output: true };
  return groupChanges({ ...e, original: false, groupOn: all }, g) || (g === "output" && (e.normalize || e.trimSilence));
}
