import { SettingsRow, Switch } from "my-you-eye";
import { useServerSaveMode } from "@/app/configStore";
import { useStartView } from "@/features/library/startView";
import { setDailyStories, useDailyStories } from "@/features/stats/stories/prefs";
import { Desc } from "./Desc";
import { DeviceNameRow, useDeviceNameInAccount } from "./DeviceNameRow";
import { InfoLabel } from "./InfoLabel";
import { StartViewPicker } from "./StartViewPicker";
import { SeparatorField, useCanSetSeparator } from "@/features/metadata/SeparatorField";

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
  const can = useCanSetSeparator();
  if (!library) return null;
  return (
    <>
      <SettingsRow
        label={<InfoLabel info="Between the values of a field with several (Artist, Album, Genre, custom tags): typing it in a field adds a value, and files hold them joined with it where a format keeps one text. Most players split on ;.">Tag Separator</InfoLabel>}
        htmlFor="tag-separator" controlWidth="auto" description={<Desc>{can ? "For the whole library. Changing it offers to write the tracks again." : "Set by the server's admin."}</Desc>}
      >
        {/* Up to 5 characters: a small box beside the label at every width (owner, 2026-12-09). */}
        <div className="w-20" data-short><SeparatorField id="tag-separator" /></div>
      </SettingsRow>
      {!nameInAccount && <DeviceNameRow />}
    </>
  );
}
