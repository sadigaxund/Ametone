import { SegmentedControl } from "my-you-eye";
import { EFFECT_DEFAULTS, useEffects } from "@/stores/downloadEffects";
import { onEffectChange, updateSilenceVisualization } from "../../preview/controller";
import { changeFx, setFx } from "../fxActions";
import { FxSlider } from "../FxSlider";
import { FxRow } from "../FxRow";
import { GroupPane } from "../GroupPane";
import { LabeledSwitch } from "../LabeledSwitch";
import { LOUDNESS } from "../options";
import { balanceText } from "../fmt";

const OFF = { value: "", label: "Off" };
const LOUD = [OFF, ...[...LOUDNESS].reverse()];
/** Trim silence slider: the far left is "off", then the threshold in dB (quieter than it counts as silence). */
const TRIM_OFF = -61;

export function OutputTab() {
  const fx = useEffects();
  const fade = (label: string, key: "fadeIn" | "fadeOut") => (
    <FxSlider
      label={label} min={0} max={10} step={0.5} value={fx[key]} text={fx[key] ? `${fx[key]} s` : "off"} resetTo={0}
      onChange={(v) => setFx({ [key]: v })} onCommit={onEffectChange}
    />
  );
  return (
    <GroupPane group="output">
      <FxRow label="Loudness" wide>
        <SegmentedControl
          size="sm" aria-label="Loudness" fullWidth options={LOUD} value={fx.normalize ? fx.normalizeI : ""}
          onValueChange={(v) => changeFx(v ? { normalize: true, normalizeI: v } : { normalize: false })}
        />
      </FxRow>
      <FxSlider
        label="Trim Silence" min={TRIM_OFF} max={-20} step={1} value={fx.trimSilence ? Number(fx.silenceThresh) : TRIM_OFF}
        text={fx.trimSilence ? `${fx.silenceThresh} dB` : "off"} resetTo={Number(EFFECT_DEFAULTS.silenceThresh)}
        onChange={(v) => setFx(v === TRIM_OFF ? { trimSilence: false } : { trimSilence: true, silenceThresh: String(v) })}
        onCommit={() => void updateSilenceVisualization()}
      />
      {fade("Fade In", "fadeIn")}
      {fade("Fade Out", "fadeOut")}
      <FxSlider
        label="Balance" min={-100} max={100} step={5} value={fx.balance} text={balanceText(fx.balance)} resetTo={0}
        onChange={(v) => setFx({ balance: v })} onCommit={onEffectChange}
      />
      <FxRow label="Channels" wide>
        <LabeledSwitch label="Mono" hint="Both speakers play the same signal" checked={fx.mono} onChange={(v) => changeFx({ mono: v })} />
      </FxRow>
    </GroupPane>
  );
}
