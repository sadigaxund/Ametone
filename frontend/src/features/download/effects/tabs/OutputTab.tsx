import { SegmentedControl } from "my-you-eye";
import { EFFECT_DEFAULTS, useEffects } from "@/stores/downloadEffects";
import { onEffectChange, updateSilenceVisualization } from "../../preview/controller";
import { changeFx, setFx } from "../fxActions";
import { FxSlider } from "../FxSlider";
import { FxRow } from "../FxRow";
import { GroupPane } from "../GroupPane";
import { FxSwitch } from "../FxSwitch";
import { LOUDNESS } from "../options";
import { balanceText } from "../fmt";

const OFF = { value: "", label: "Off" };
const LOUD = [OFF, ...[...LOUDNESS].reverse()];
/** Trim silence slider: the far left is "off", then the threshold in dB (quieter than it counts as silence). */
const TRIM_OFF = -61;

export function OutputTab() {
  const fx = useEffects();
  const fade = (label: string, hint: string, key: "fadeIn" | "fadeOut") => (
    <FxSlider
      label={label} hint={hint} min={0} max={10} step={0.5} value={fx[key]} text={fx[key] ? `${fx[key]} s` : "off"} resetTo={0}
      onChange={(v) => setFx({ [key]: v })} onCommit={onEffectChange}
    />
  );
  return (
    <GroupPane group="output">
      <FxRow label="Loudness" hint="Off keeps the source level. Quiet, Normal, Loud measure the song and set it to −23, −16, −12 LUFS, with a peak limiter" wide>
        <SegmentedControl
          size="sm" aria-label="Loudness" fullWidth options={LOUD} value={fx.normalize ? fx.normalizeI : ""}
          onValueChange={(v) => changeFx(v ? { normalize: true, normalizeI: v } : { normalize: false })}
        />
      </FxRow>
      <FxSlider
        label="Trim" hint="Trims silence at the start and end. Quieter than this counts as silence, and far left is off" min={TRIM_OFF} max={-20} step={1} value={fx.trimSilence ? Number(fx.silenceThresh) : TRIM_OFF}
        text={fx.trimSilence ? `${fx.silenceThresh} dB` : "off"} resetTo={Number(EFFECT_DEFAULTS.silenceThresh)}
        onChange={(v) => setFx(v === TRIM_OFF ? { trimSilence: false } : { trimSilence: true, silenceThresh: String(v) })}
        onCommit={() => void updateSilenceVisualization()}
      />
      {fade("Fade In", "Fades up from silence at the start. Far left is off", "fadeIn")}
      {fade("Fade Out", "Fades to silence at the end. Far left is off", "fadeOut")}
      <FxSlider
        label="Balance" hint="Moves the sound to the left or right" min={-100} max={100} step={5} value={fx.balance} text={balanceText(fx.balance)} resetTo={0}
        onChange={(v) => setFx({ balance: v })} onCommit={onEffectChange}
      />
      <FxSwitch label="Mono" hint="Both speakers play the same signal" checked={fx.mono} onChange={(v) => changeFx({ mono: v })} />
    </GroupPane>
  );
}
