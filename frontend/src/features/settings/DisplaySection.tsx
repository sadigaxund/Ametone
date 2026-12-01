import { useState } from "react";
import { Input, SegmentedControl, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { defaultName, deviceName, setDeviceName } from "@/features/player/device";
import { reconnectShared } from "@/features/player/shared";
import { useServerSaveMode } from "@/app/configStore";
import { setDailyStories, useDailyStories } from "@/features/stats/stories/prefs";
import { setUiScale, UI_SCALES, useUiScale, type UiScale } from "@/app/uiScale";
import { Desc } from "./Desc";

const SCALE_OPTIONS = UI_SCALES.map((v) => ({ value: v, label: v === "auto" ? "Auto" : `${v}%` }));

/** Display (this device): interface size, its name in the device list, and whether the daily stories open by themselves. */
export function DisplaySection() {
  const scale = useUiScale();
  const library = useServerSaveMode();
  const stories = useDailyStories();
  const [name, setName] = useState(() => (deviceName() === defaultName() ? "" : deviceName()));
  return (
    <SettingsSection title="Display" description="This device only.">
      {/* controlWidth auto: segments spill past the border in a fixed column (sadigaxund/my-you-eye#115). */}
      <SettingsRow label="Interface Size" controlWidth="auto" description={<Desc>Auto is larger on wide screens.</Desc>}>
        <SegmentedControl<UiScale> size="sm" scrollable aria-label="Interface size" options={SCALE_OPTIONS} value={scale} onValueChange={setUiScale} />
      </SettingsRow>
      {library && (
        <SettingsRow label="This Device's Name" description={<Desc>Shown in the device list of every player.</Desc>}>
          <Input
            size="sm" aria-label="This device's name" placeholder={defaultName()} value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => { setDeviceName(name); reconnectShared(); }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        </SettingsRow>
      )}
      {library && (
        <SettingsRow label="Daily Stories" controlWidth="auto" htmlFor="daily-stories" description={<Desc>Full screen on the first open of the day. Always in Stats.</Desc>}>
          <Switch id="daily-stories" size="sm" checked={stories} onCheckedChange={setDailyStories} />
        </SettingsRow>
      )}
    </SettingsSection>
  );
}
