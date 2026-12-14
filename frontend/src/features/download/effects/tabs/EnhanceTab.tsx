import { useState } from "react";
import { SegmentedControl } from "my-you-eye";
import { useEffects } from "@/stores/downloadEffects";
import { changeFx } from "../fxActions";
import { FxRow } from "../FxRow";
import { GroupPane } from "../GroupPane";
import { FxSwitch } from "../FxSwitch";
import { OptionSelect } from "../OptionSelect";
import { ENHANCE_INTENSITY, ENHANCE_KINDS } from "../options";

const STRENGTH = [{ value: "off", label: "Off" }, ...ENHANCE_INTENSITY];

/**
 * Enhance: the dropdown picks the kind, the Strength row Off / Low / Mid / High (approved 2026-11-29). Off only turns
 * the Enhance effect off; Denoise and De-ess below are separate effects of the same group. The kind is remembered
 * while off, so picking a strength again brings it back.
 */
export function EnhanceTab() {
  const fx = useEffects();
  const [kind, setKind] = useState(fx.enhanceMode || "Restore");
  const shownKind = fx.enhanceMode || kind;
  return (
    <GroupPane group="enhance">
      <FxRow label="Enhance" hint="Restore lost highs, clearer vocals, more sparkle, or warmth" wide>
        <OptionSelect
          label="Enhance Kind" value={shownKind} options={ENHANCE_KINDS}
          onChange={(v) => { setKind(v); if (fx.enhanceMode) changeFx({ enhanceMode: v }); }}
        />
      </FxRow>
      <FxRow label="Strength" hint="How much of the chosen enhancement. Off turns it off" wide>
        <SegmentedControl
          size="sm" aria-label="Enhance strength" fullWidth options={STRENGTH}
          value={fx.enhanceMode ? fx.enhanceIntensity : "off"}
          onValueChange={(v) => changeFx(v === "off" ? { enhanceMode: "" } : { enhanceMode: shownKind, enhanceIntensity: v })}
        />
      </FxRow>
      <FxSwitch label="Denoise" hint="Removes steady background noise (hiss, hum)" checked={fx.denoise} onChange={(v) => changeFx({ denoise: v })} />
      <FxSwitch label="De-ess" hint="Softens harsh S sounds" checked={fx.deess} onChange={(v) => changeFx({ deess: v })} />
    </GroupPane>
  );
}
