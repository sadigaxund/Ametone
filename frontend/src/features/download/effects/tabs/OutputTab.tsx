import { FormField, SegmentedControl } from "my-you-eye";
import { useEffects } from "@/stores/downloadEffects";
import { onEffectChange, updateSilenceVisualization } from "../../preview/controller";
import { changeFx, setFx } from "../fxActions";
import { FxSlider } from "../FxSlider";
import { GroupPane } from "../GroupPane";
import { OptionSelect } from "../OptionSelect";
import { LOUDNESS, SILENCE_THRESHOLDS } from "../options";
import { balanceText } from "../fmt";

const OFF = { value: "", label: "Off" };
const LOUD = [OFF, ...[...LOUDNESS].reverse()];
const TRIM = [OFF, ...SILENCE_THRESHOLDS];
const CHANNELS = [{ value: "stereo", label: "Stereo" }, { value: "mono", label: "Mono" }];

export function OutputTab() {
  const fx = useEffects();
  const fade = (label: string, key: "fadeIn" | "fadeOut") => (
    <FxSlider
      label={label} min={0} max={10} step={0.5} value={fx[key]} text={fx[key] ? `${fx[key]} s` : "off"}
      onChange={(v) => setFx({ [key]: v })} onCommit={onEffectChange}
    />
  );
  return (
    <GroupPane group="output">
      <FormField label="Loudness" layout="inline">
        <OptionSelect
          label="Loudness" value={fx.normalize ? fx.normalizeI : ""} options={LOUD}
          onChange={(v) => changeFx(v ? { normalize: true, normalizeI: v } : { normalize: false })}
        />
      </FormField>
      <FormField label="Trim silence" layout="inline">
        <OptionSelect
          label="Trim silence" value={fx.trimSilence ? fx.silenceThresh : ""} options={TRIM}
          onChange={(v) => { setFx(v ? { trimSilence: true, silenceThresh: v } : { trimSilence: false }); void updateSilenceVisualization(); }}
        />
      </FormField>
      {fade("Fade in", "fadeIn")}
      {fade("Fade out", "fadeOut")}
      <FxSlider
        label="Balance" min={-100} max={100} step={5} value={fx.balance} text={balanceText(fx.balance)} resetTo={0}
        onChange={(v) => setFx({ balance: v })} onCommit={onEffectChange}
      />
      <FormField label="Channels" layout="inline">
        <SegmentedControl
          size="sm" aria-label="Channels" options={CHANNELS} value={fx.mono ? "mono" : "stereo"}
          onValueChange={(v) => changeFx({ mono: v === "mono" })}
        />
      </FormField>
    </GroupPane>
  );
}
