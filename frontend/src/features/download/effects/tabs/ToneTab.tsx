import { useEffects } from "@/stores/downloadEffects";
import { changeFx, setFx } from "../fxActions";
import { FxSlider } from "../FxSlider";
import { FxRow } from "../FxRow";
import { GroupPane } from "../GroupPane";
import { onEffectChange } from "../../preview/controller";
import { OptionSelect } from "../OptionSelect";
import { BANDS, BUILTIN_EQ, findProfile, profileValues, toneTarget } from "../eqProfiles";
import { signed } from "../fmt";

const OPTS = [{ value: "", label: "Off" }, ...BUILTIN_EQ.map((p) => ({ value: p.name, label: p.name }))];

/** EQ profile chooser, then the five bands it sets, then Sub-bass and Air. Each slider resets to the profile's value. */
export function ToneTab() {
  const fx = useEffects();
  const list = BUILTIN_EQ;
  return (
    <GroupPane group="tone">
      <FxRow label="EQ" wide>
        <OptionSelect label="EQ" value={fx.eqProfile} options={OPTS} onChange={(v) => changeFx(profileValues(findProfile(v, list)))} />
      </FxRow>
      {BANDS.map((b) => (
        <FxSlider
          key={b.key} label={b.label} hint={b.hint} min={-12} max={12} step={1} value={fx[b.key]} text={`${signed(fx[b.key])} dB`}
          resetTo={toneTarget(fx, b.key, list)} onChange={(v) => setFx({ [b.key]: v })} onCommit={onEffectChange}
        />
      ))}
      <FxSlider
        label="Sub-bass" min={0} max={100} step={1} value={fx.sub} text={`${fx.sub} %`} resetTo={toneTarget(fx, "sub", list)}
        onChange={(v) => setFx({ sub: v })} onCommit={onEffectChange}
      />
      <FxSlider
        label="Air" min={0} max={100} step={1} value={fx.air} text={`${fx.air} %`} resetTo={toneTarget(fx, "air", list)}
        onChange={(v) => setFx({ air: v })} onCommit={onEffectChange}
      />
    </GroupPane>
  );
}
