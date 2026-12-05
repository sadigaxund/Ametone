import { SettingsRow, Switch } from "my-you-eye";
import { useServerSaveMode } from "@/app/configStore";
import { useStartView } from "@/features/library/startView";
import { setDailyStories, useDailyStories } from "@/features/stats/stories/prefs";
import { Desc } from "./Desc";
import { DeviceNameRow, useDeviceNameInAccount } from "./DeviceNameRow";
import { InfoLabel } from "./InfoLabel";
import { StartViewPicker } from "./StartViewPicker";

/**
 * This device's library settings, at the end of Settings › Library (owner, 2026-12-05; they were in Display): its name
 * (in Account instead while sign-in is on, beside the signed-in devices), where Library opens, Daily Stories.
 */
/** Daily Stories, the first row of Settings › Library (owner, 2026-12-05). */
export function DailyStoriesRow() {
  const library = useServerSaveMode();
  const stories = useDailyStories();
  if (!library) return null;
  return (
    <SettingsRow label={<InfoLabel info="Full screen, on the first open of the day. They are always in Stats too.">Daily Stories</InfoLabel>} controlWidth="auto" htmlFor="daily-stories" description={<Desc>On the first open of the day.</Desc>}>
      <Switch id="daily-stories" size="sm" checked={stories} onCheckedChange={setDailyStories} />
    </SettingsRow>
  );
}

export function LibraryPrefRows() {
  const library = useServerSaveMode();
  const nameInAccount = useDeviceNameInAccount();
  const start = useStartView((s) => s.view);
  if (!library) return null;
  return (
    <>
      {!nameInAccount && <DeviceNameRow />}
      <SettingsRow label="Library Opens On" description={<Desc>Also where the logo takes you.</Desc>}>
        <StartViewPicker value={start} />
      </SettingsRow>
    </>
  );
}
