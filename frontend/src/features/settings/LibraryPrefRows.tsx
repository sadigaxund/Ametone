import { SettingsRow, Switch } from "my-you-eye";
import { useServerSaveMode } from "@/app/configStore";
import { useStartView } from "@/features/library/startView";
import { setDailyStories, useDailyStories } from "@/features/stats/stories/prefs";
import { Desc } from "./Desc";
import { DeviceNameRow, useDeviceNameInAccount } from "./DeviceNameRow";
import { InfoLabel } from "./InfoLabel";
import { StartViewPicker } from "./StartViewPicker";

/**
 * Daily Stories and, right under it, Library Opens On: the first rows of Settings › Library (owner, 2026-12-05;
 * Library Opens On moved up beside it 2026-12-06).
 */
export function DailyStoriesRow() {
  const library = useServerSaveMode();
  const stories = useDailyStories();
  const start = useStartView((s) => s.view);
  if (!library) return null;
  return (
    <>
      <SettingsRow label={<InfoLabel info="Full screen, on the first open of the day. They are always in Stats too.">Daily Stories</InfoLabel>} controlWidth="auto" htmlFor="daily-stories" description={<Desc>On the first open of the day.</Desc>}>
        <Switch id="daily-stories" size="sm" checked={stories} onCheckedChange={setDailyStories} />
      </SettingsRow>
      <SettingsRow label="Library Opens On" description={<Desc>Also where the logo takes you.</Desc>}>
        <StartViewPicker value={start} />
      </SettingsRow>
    </>
  );
}

/** This device's name, at the end of Settings › Library (in Account instead while sign-in is on). */

export function LibraryPrefRows() {
  const library = useServerSaveMode();
  const nameInAccount = useDeviceNameInAccount();
  if (!library || nameInAccount) return null;
  return <DeviceNameRow />;
}
