import { SegmentedControl, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { useServerSaveMode } from "@/app/configStore";
import { setDailyStories, useDailyStories } from "@/features/stats/stories/prefs";
import { setUiScale, UI_SCALES, useUiScale, type UiScale } from "@/app/uiScale";
import { setRain, useRain, type RainLevel } from "@/app/rain";
import { setBackdrop, useBackdrop, type FogColours, type FogMode } from "@/features/backdrop/prefs";
import { OptionSelect } from "@/features/download/effects/OptionSelect";
import { usePlaylists } from "@/features/library/data";
import { setStartView, useStartView } from "@/features/library/startView";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";
import { DeviceNameRow, useDeviceNameInAccount } from "./DeviceNameRow";

const RAIN_OPTIONS = [{ value: "off", label: "Off" }, { value: "drizzle", label: "Drizzle" }, { value: "steady", label: "Steady" }] as const satisfies readonly { value: RainLevel; label: string }[];
const FOG_OPTIONS = [{ value: "off", label: "Off" }, { value: "still", label: "Still" }, { value: "glow", label: "Glow" }, { value: "mist", label: "Mist" }] as const satisfies readonly { value: FogMode; label: string }[];
const COLOUR_OPTIONS = [{ value: "rain", label: "Rain Blue" }, { value: "cover", label: "From the Cover" }] as const satisfies readonly { value: FogColours; label: string }[];
const SCALE_OPTIONS = UI_SCALES.map((v) => ({ value: v, label: v === "auto" ? "Auto" : `${v}%` }));

/** Display (this device): interface size, the fog and rain behind the page (docs/background-design.md), its name in the device list, and whether the daily stories open by themselves. */
export function DisplaySection() {
  const scale = useUiScale();
  const library = useServerSaveMode();
  const stories = useDailyStories();
  const rain = useRain();
  const look = useBackdrop();
  const nameInAccount = useDeviceNameInAccount();
  const start = useStartView((s) => s.view);
  return (
    <SettingsSection title="Display" description="This device only.">
      {/* controlWidth auto: segments spill past the border in a fixed column (sadigaxund/my-you-eye#115). */}
      <SettingsRow label="Interface Size" controlWidth="auto" description={<Desc>Auto is larger on wide screens.</Desc>}>
        <SegmentedControl<UiScale> size="sm" scrollable aria-label="Interface size" options={SCALE_OPTIONS} value={scale} onValueChange={setUiScale} />
      </SettingsRow>
      <SettingsRow label={<InfoLabel info="Still stays put, Glow drifts slowly, Mist flows. Off when your system asks for less motion.">Fog</InfoLabel>} controlWidth="auto" description={<Desc>Behind the page.</Desc>}>
        <SegmentedControl<FogMode> size="sm" aria-label="Fog" options={FOG_OPTIONS} value={look.fog} onValueChange={(fog) => setBackdrop({ fog })} />
      </SettingsRow>
      <SettingsRow label="Fog Colours" controlWidth="auto" description={<Desc>Rain Blue, or the playing track&apos;s cover.</Desc>}>
        <SegmentedControl<FogColours> size="sm" aria-label="Fog colours" options={COLOUR_OPTIONS} value={look.colours} onValueChange={(colours) => setBackdrop({ colours })} />
      </SettingsRow>
      <SettingsRow label="Breathes with the Music" controlWidth="auto" htmlFor="fog-breathe" description={<Desc>Brightens on loud moments.</Desc>}>
        <Switch id="fog-breathe" size="sm" checked={look.breathe} disabled={look.fog === "off" || look.fog === "still"} onCheckedChange={(breathe) => setBackdrop({ breathe })} />
      </SettingsRow>
      <SettingsRow label={<InfoLabel info="Off when your system asks for less motion.">Rain</InfoLabel>} controlWidth="auto" description={<Desc>Falls behind the page.</Desc>}>
        <SegmentedControl<RainLevel> size="sm" aria-label="Rain" options={RAIN_OPTIONS} value={rain} onValueChange={setRain} />
      </SettingsRow>
      <SettingsRow label="Ripples" controlWidth="auto" htmlFor="rain-ripples" description={<Desc>Drops landing along the bottom.</Desc>}>
        <Switch id="rain-ripples" size="sm" checked={look.ripples} disabled={rain === "off"} onCheckedChange={(ripples) => setBackdrop({ ripples })} />
      </SettingsRow>
      {library && (
        <SettingsRow label="Library Opens On" controlWidth="auto" description={<Desc>Also where the logo takes you.</Desc>}>
          <StartViewSelect value={start} />
        </SettingsRow>
      )}
      {library && !nameInAccount && <DeviceNameRow />}
      {library && (
        <SettingsRow label={<InfoLabel info="Full screen, on the first open of the day. They are always in Stats too.">Daily Stories</InfoLabel>} controlWidth="auto" htmlFor="daily-stories" description={<Desc>On the first open of the day.</Desc>}>
          <Switch id="daily-stories" size="sm" checked={stories} onCheckedChange={setDailyStories} />
        </SettingsRow>
      )}
    </SettingsSection>
  );
}

/** All Tracks, Favorites, Browse, then every playlist; a deleted playlist reads as All Tracks. */
function StartViewSelect({ value }: { value: string }) {
  const { playlists } = usePlaylists();
  const options = [
    { value: "all", label: "All Tracks" },
    { value: "favorites", label: "Favorites" },
    { value: "browse", label: "Browse" },
    ...playlists.map((p) => ({ value: `playlist:${p.id}`, label: p.name })),
  ];
  const shown = options.some((o) => o.value === value) ? value : "all";
  return <OptionSelect label="Library opens on" options={options} value={shown} onChange={setStartView} />;
}
