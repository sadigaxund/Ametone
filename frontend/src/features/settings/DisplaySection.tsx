import { SegmentedControl, SettingsRow, SettingsSection } from "my-you-eye";
import { setUiScale, UI_SCALES, useUiScale, type UiScale } from "@/app/uiScale";
import { Desc } from "./Desc";

const SCALE_OPTIONS = UI_SCALES.map((v) => ({ value: v, label: v === "auto" ? "Auto" : `${v}%` }));

/** Display (this device): interface size. */
export function DisplaySection() {
  const scale = useUiScale();
  return (
    <SettingsSection title="Display" description="This device only.">
      {/* controlWidth auto: segments spill past the border in a fixed column (sadigaxund/my-you-eye#115). */}
      <SettingsRow label="Interface Size" controlWidth="auto" description={<Desc>Auto is larger on wide screens.</Desc>}>
        <SegmentedControl<UiScale> size="sm" scrollable aria-label="Interface size" options={SCALE_OPTIONS} value={scale} onValueChange={setUiScale} />
      </SettingsRow>
    </SettingsSection>
  );
}
