import { FormField } from "my-you-eye";
import { useEffects } from "@/stores/downloadEffects";
import { changeFx, setFx } from "../fxActions";
import { FxSlider } from "../FxSlider";
import { GroupPane } from "../GroupPane";
import { onEffectChange } from "../../preview/controller";
import { OptionSelect } from "../OptionSelect";
import { EQ_PRESETS } from "../options";
import { signed } from "../fmt";

const OPTS = [{ value: "", label: "Off" }, ...EQ_PRESETS];

export function ToneTab() {
  const fx = useEffects();
  const db = (label: string, key: "bass" | "mid" | "treble") => (
    <FxSlider
      label={label} min={-12} max={12} step={1} value={fx[key]} text={`${signed(fx[key])} dB`}
      onChange={(v) => setFx({ [key]: v })} onCommit={onEffectChange}
    />
  );
  return (
    <GroupPane group="tone">
      <FormField label="EQ preset" layout="inline">
        <OptionSelect
          label="EQ preset" value={fx.eqOn ? fx.eqPreset : ""} options={OPTS}
          onChange={(v) => changeFx(v ? { eqOn: true, eqPreset: v } : { eqOn: false })}
        />
      </FormField>
      <FxSlider
        label="Preset amount" min={0} max={150} step={5} value={fx.eqAmount} text={`${fx.eqAmount} %`}
        onChange={(v) => setFx({ eqAmount: v })} onCommit={onEffectChange}
      />
      {db("Bass", "bass")}
      {db("Mid", "mid")}
      {db("Treble", "treble")}
      <FxSlider label="Sub-bass" min={0} max={100} step={1} value={fx.sub} text={`${fx.sub} %`} onChange={(v) => setFx({ sub: v })} onCommit={onEffectChange} />
      <FxSlider label="Air" min={0} max={100} step={1} value={fx.air} text={`${fx.air} %`} onChange={(v) => setFx({ air: v })} onCommit={onEffectChange} />
    </GroupPane>
  );
}
