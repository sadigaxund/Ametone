import { SegmentedControl } from "my-you-eye";
import { EFFECT_DEFAULTS, useEffects } from "@/stores/downloadEffects";
import { onEffectChange } from "../../preview/controller";
import { changeFx, setFx } from "../fxActions";
import { FxSlider } from "../FxSlider";
import { FxRow } from "../FxRow";
import { GroupPane } from "../GroupPane";
import { LabeledSwitch } from "../LabeledSwitch";
import { perTurn } from "../fmt";
import { useHeadphone3d } from "../useHeadphone3d";

const REVERBS = [
  { value: "", label: "Off" }, { value: "room", label: "Room" }, { value: "plate", label: "Plate" }, { value: "hall", label: "Hall" },
];

export function SpaceTab() {
  const fx = useEffects();
  const hp3d = useHeadphone3d();
  const pct = (label: string, key: "reverbWet" | "echoRepeats" | "distance", max = 100) => (
    <FxSlider
      label={label} min={0} max={max} step={1} value={fx[key]} text={`${fx[key]} %`} resetTo={EFFECT_DEFAULTS[key]}
      onChange={(v) => setFx({ [key]: v })} onCommit={onEffectChange}
    />
  );
  return (
    <GroupPane group="space">
      <FxRow label="Reverb" wide>
        <SegmentedControl size="sm" aria-label="Reverb" fullWidth options={REVERBS} value={fx.reverb} onValueChange={(v) => changeFx({ reverb: v })} />
      </FxRow>
      {pct("Reverb Amount", "reverbWet")}
      <FxSlider
        label="Echo Time" min={0} max={800} step={10} value={fx.echoMs} text={fx.echoMs ? `${fx.echoMs} ms` : "off"} resetTo={0}
        onChange={(v) => setFx({ echoMs: v })} onCommit={onEffectChange}
      />
      {pct("Echo Repeats", "echoRepeats", 80)}
      {pct("Distance", "distance")}
      <FxSlider
        label="Stereo Width" min={0} max={200} step={5} value={fx.width} text={`${fx.width} %`} resetTo={EFFECT_DEFAULTS.width}
        onChange={(v) => setFx({ width: v })} onCommit={onEffectChange}
      />
      <FxSlider
        label="8D Rotation" min={0} max={0.5} step={0.01} value={fx.rotate} text={perTurn(fx.rotate)} resetTo={0}
        onChange={(v) => setFx({ rotate: v })} onCommit={onEffectChange}
      />
      {hp3d && (
        <FxRow label="Headphone 3D" wide>
          <LabeledSwitch label="Place sound around the head" checked={fx.hp3d} onChange={(v) => changeFx({ hp3d: v })} />
        </FxRow>
      )}
      <FxRow label="Crossfeed" wide>
        <LabeledSwitch label="Headphone Crossfeed" checked={fx.crossfeed} onChange={(v) => changeFx({ crossfeed: v })} />
      </FxRow>
    </GroupPane>
  );
}
