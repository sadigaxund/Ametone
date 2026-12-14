import { SegmentedControl } from "my-you-eye";
import { useEffects } from "@/stores/downloadEffects";
import { onEffectChange } from "../../preview/controller";
import { changeFx, setFx } from "../fxActions";
import { FxSlider } from "../FxSlider";
import { FxRow } from "../FxRow";
import { GroupPane } from "../GroupPane";
import { signed, times } from "../fmt";

const QUICK = [0.85, 1, 1.25].map((n) => ({ value: String(n), label: times(n) }));

export function SpeedTab() {
  const fx = useEffects();
  return (
    <GroupPane group="speed">
      <FxRow label="Presets" hint="Quick speeds that set the Speed slider" wide>
        <SegmentedControl
          size="sm" aria-label="Quick speed" fullWidth options={QUICK}
          value={QUICK.some((o) => o.value === String(fx.speed)) ? String(fx.speed) : undefined}
          onValueChange={(v) => changeFx({ speed: Number(v), speedPick: Number(v) })}
        />
      </FxRow>
      <FxSlider
        label="Speed" hint="Faster or slower, and the pitch follows. Reset goes back to the preset you picked" min={0.7} max={1.35} step={0.01} value={fx.speed} text={times(fx.speed)} resetTo={fx.speedPick}
        onChange={(v) => setFx({ speed: v })} onCommit={onEffectChange}
      />
      <FxSlider
        label="Tempo" hint="Faster or slower, and the key stays" min={0.7} max={1.35} step={0.01} value={fx.tempo} text={times(fx.tempo)} resetTo={1}
        onChange={(v) => setFx({ tempo: v })} onCommit={onEffectChange}
      />
      <FxSlider
        label="Key" hint="Higher or lower in semitones, and the tempo stays" min={-6} max={6} step={1} value={fx.key} text={`${signed(fx.key)} st`} resetTo={0}
        onChange={(v) => setFx({ key: v })} onCommit={onEffectChange}
      />
    </GroupPane>
  );
}
