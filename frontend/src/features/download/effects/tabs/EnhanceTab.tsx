import { FormField, SegmentedControl } from "my-you-eye";
import { useEffects } from "@/stores/downloadEffects";
import { changeFx } from "../fxActions";
import { GroupPane } from "../GroupPane";
import { LabeledSwitch } from "../LabeledSwitch";
import { OptionSelect } from "../OptionSelect";
import { ENHANCE_INTENSITY, ENHANCE_MODES } from "../options";

export function EnhanceTab() {
  const fx = useEffects();
  return (
    <GroupPane group="enhance">
      <FormField label="Enhance" layout="inline">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="min-w-40 flex-1">
            <OptionSelect label="Enhance mode" value={fx.enhanceMode} options={ENHANCE_MODES} onChange={(v) => changeFx({ enhanceMode: v })} />
          </span>
          <SegmentedControl
            size="sm" aria-label="Enhance intensity" value={fx.enhanceMode ? fx.enhanceIntensity : ""}
            options={ENHANCE_INTENSITY.map((o) => ({ ...o, disabled: fx.enhanceMode === "" }))}
            onValueChange={(v) => changeFx({ enhanceIntensity: v })}
          />
        </div>
      </FormField>
      <FormField label="Denoise" layout="inline">
        <LabeledSwitch label="Remove steady background noise" checked={fx.denoise} onChange={(v) => changeFx({ denoise: v })} />
      </FormField>
      <FormField label="De-ess" layout="inline">
        <LabeledSwitch label="Soften harsh S sounds" checked={fx.deess} onChange={(v) => changeFx({ deess: v })} />
      </FormField>
    </GroupPane>
  );
}
