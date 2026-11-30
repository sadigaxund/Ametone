import { SegmentedControl } from "my-you-eye";
import { EFFECT_DEFAULTS, useEffects } from "@/stores/downloadEffects";
import { onEffectChange } from "../../preview/controller";
import { changeFx, setFx } from "../fxActions";
import { FxSlider } from "../FxSlider";
import { FxRow } from "../FxRow";
import { GroupPane } from "../GroupPane";
import { FxSwitch } from "../FxSwitch";
import { perTurn } from "../fmt";
import { useHeadphone3d } from "../useHeadphone3d";

const REVERBS = [
  { value: "", label: "Off" }, { value: "room", label: "Room" }, { value: "plate", label: "Plate" }, { value: "hall", label: "Hall" },
];

export function SpaceTab() {
  const fx = useEffects();
  const hp3d = useHeadphone3d();
  const pct = (label: string, hint: string, key: "reverbWet" | "echoRepeats" | "distance", max = 100) => (
    <FxSlider
      label={label} hint={hint} min={0} max={max} step={1} value={fx[key]} text={`${fx[key]} %`} resetTo={EFFECT_DEFAULTS[key]}
      onChange={(v) => setFx({ [key]: v })} onCommit={onEffectChange}
    />
  );
  return (
    <GroupPane group="space">
      <FxRow label="Reverb" hint="The kind of room the sound plays in" wide>
        <SegmentedControl size="sm" aria-label="Reverb" fullWidth options={REVERBS} value={fx.reverb} onValueChange={(v) => changeFx({ reverb: v })} />
      </FxRow>
      {pct("Reverb Mix", "How much reverb (room sound) is mixed in", "reverbWet")}
      <FxSlider
        label="Echo Time" hint="Delay between repeats; far left is off" min={0} max={800} step={10} value={fx.echoMs} text={fx.echoMs ? `${fx.echoMs} ms` : "off"} resetTo={0}
        onChange={(v) => setFx({ echoMs: v })} onCommit={onEffectChange}
      />
      {pct("Repeats", "Echo repeats: how long the echo keeps going", "echoRepeats", 80)}
      {pct("Distance", "Moves the sound further away (softer highs)", "distance")}
      <FxSlider
        label="Width" hint="Stereo width: narrower (mono at 0 %) or wider than the original" min={0} max={200} step={5} value={fx.width} text={`${fx.width} %`} resetTo={EFFECT_DEFAULTS.width}
        onChange={(v) => setFx({ width: v })} onCommit={onEffectChange}
      />
      <FxSlider
        label="8D Rotation" hint="Turns per second around your head; far left is off" min={0} max={0.5} step={0.01} value={fx.rotate} text={perTurn(fx.rotate)} resetTo={0}
        onChange={(v) => setFx({ rotate: v })} onCommit={onEffectChange}
      />
      {hp3d && (
        <FxSwitch label="Headphone 3D" hint="Places the sound around your head (headphones)" checked={fx.hp3d} onChange={(v) => changeFx({ hp3d: v })} />
      )}
      <FxSwitch label="Crossfeed" hint="Blends left and right a little; easier on headphones" checked={fx.crossfeed} onChange={(v) => changeFx({ crossfeed: v })} />
    </GroupPane>
  );
}
