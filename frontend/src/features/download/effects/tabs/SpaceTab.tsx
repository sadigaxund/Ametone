import { FormField, SegmentedControl } from "my-you-eye";
import { useEffects } from "@/stores/downloadEffects";
import { onEffectChange } from "../../preview/controller";
import { changeFx, setFx } from "../fxActions";
import { FxSlider } from "../FxSlider";
import { GroupPane } from "../GroupPane";
import { FILL } from "../segmented";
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
      label={label} min={0} max={max} step={1} value={fx[key]} text={`${fx[key]} %`}
      onChange={(v) => setFx({ [key]: v })} onCommit={onEffectChange}
    />
  );
  return (
    <GroupPane group="space">
      <FormField label="Reverb" layout="inline">
        <SegmentedControl size="sm" aria-label="Reverb" className={FILL} options={REVERBS} value={fx.reverb} onValueChange={(v) => changeFx({ reverb: v })} />
      </FormField>
      {pct("Reverb amount", "reverbWet")}
      <FxSlider
        label="Echo time" min={0} max={800} step={10} value={fx.echoMs} text={fx.echoMs ? `${fx.echoMs} ms` : "off"}
        onChange={(v) => setFx({ echoMs: v })} onCommit={onEffectChange}
      />
      {pct("Echo repeats", "echoRepeats", 80)}
      {pct("Distance", "distance")}
      <FxSlider
        label="Stereo width" min={0} max={200} step={5} value={fx.width} text={`${fx.width} %`}
        onChange={(v) => setFx({ width: v })} onCommit={onEffectChange}
      />
      <FxSlider
        label="8D rotation" min={0} max={0.5} step={0.01} value={fx.rotate} text={perTurn(fx.rotate)}
        onChange={(v) => setFx({ rotate: v })} onCommit={onEffectChange}
      />
      {hp3d && (
        <FormField label="Headphone 3D" layout="inline">
          <LabeledSwitch label="Place sound around the head" checked={fx.hp3d} onChange={(v) => changeFx({ hp3d: v })} />
        </FormField>
      )}
      <FormField label="Crossfeed" layout="inline">
        <LabeledSwitch label="Headphone crossfeed" checked={fx.crossfeed} onChange={(v) => changeFx({ crossfeed: v })} />
      </FormField>
    </GroupPane>
  );
}
