import { useEffects } from "@/stores/downloadEffects";
import { setFx } from "../fxActions";
import { FxSlider } from "../FxSlider";
import { GroupPane } from "../GroupPane";
import { onEffectChange } from "../../preview/controller";
import { EqRow } from "../EqRow";
import { BANDS, BUILTIN_EQ, toneTarget } from "../eqProfiles";
import { useFxPresets } from "@/stores/fxPresets";
import { signed } from "../fmt";

/** EQ profile chooser, then the five bands it sets, then Sub-bass and Air. Each slider resets to the profile's value. */
export function ToneTab() {
  const fx = useEffects();
  const mine = useFxPresets((s) => s.doc.eq);
  const list = [...mine, ...BUILTIN_EQ];
  return (
    <GroupPane group="tone">
      <EqRow />
      {BANDS.map((b) => (
        <FxSlider
          key={b.key} label={b.label} hint={b.hint} min={-12} max={12} step={1} value={fx[b.key]} text={`${signed(fx[b.key])} dB`}
          resetTo={toneTarget(fx, b.key, list)} onChange={(v) => setFx({ [b.key]: v })} onCommit={onEffectChange}
        />
      ))}
      <FxSlider
        label="Sub-bass" hint="Adds deep bass harmonics, heard even on small speakers" min={0} max={100} step={1} value={fx.sub} text={`${fx.sub} %`} resetTo={toneTarget(fx, "sub", list)}
        onChange={(v) => setFx({ sub: v })} onCommit={onEffectChange}
      />
      <FxSlider
        label="Air" hint="Adds sparkle above 6 kHz" min={0} max={100} step={1} value={fx.air} text={`${fx.air} %`} resetTo={toneTarget(fx, "air", list)}
        onChange={(v) => setFx({ air: v })} onCommit={onEffectChange}
      />
    </GroupPane>
  );
}
