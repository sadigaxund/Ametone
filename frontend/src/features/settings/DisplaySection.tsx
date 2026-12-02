import { useState } from "react";
import { Input, SegmentedControl, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { defaultName, deviceName, setDeviceName } from "@/features/player/device";
import { reconnectShared } from "@/features/player/shared";
import { useServerSaveMode } from "@/app/configStore";
import { setDailyStories, useDailyStories } from "@/features/stats/stories/prefs";
import { setUiScale, UI_SCALES, useUiScale, type UiScale } from "@/app/uiScale";
import { setRain, useRain, type RainLevel } from "@/app/rain";
import { setBackdrop, useBackdrop, type FogColours, type FogMode } from "@/features/backdrop/prefs";
import { OptionSelect } from "@/features/download/effects/OptionSelect";
import { usePlaylists } from "@/features/library/data";
import { setStartView, useStartView } from "@/features/library/startView";
import { Desc } from "./Desc";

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
  const [name, setName] = useState(() => (deviceName() === defaultName() ? "" : deviceName()));
  const start = useStartView((s) => s.view);
  return (
    <SettingsSection title="Display" description="This device only.">
      {/* controlWidth auto: segments spill past the border in a fixed column (sadigaxund/my-you-eye#115). */}
      <SettingsRow label="Interface Size" controlWidth="auto" description={<Desc>Auto is larger on wide screens.</Desc>}>
        <SegmentedControl<UiScale> size="sm" scrollable aria-label="Interface size" options={SCALE_OPTIONS} value={scale} onValueChange={setUiScale} />
      </SettingsRow>
      <SettingsRow label="Fog" controlWidth="auto" description={<Desc>Behind the page. Glow drifts, Mist flows.</Desc>}>
        <SegmentedControl<FogMode> size="sm" aria-label="Fog" options={FOG_OPTIONS} value={look.fog} onValueChange={(fog) => setBackdrop({ fog })} />
      </SettingsRow>
      <SettingsRow label="Fog Colours" controlWidth="auto" description={<Desc>From the Cover takes them from what is playing.</Desc>}>
        <SegmentedControl<FogColours> size="sm" aria-label="Fog colours" options={COLOUR_OPTIONS} value={look.colours} onValueChange={(colours) => setBackdrop({ colours })} />
      </SettingsRow>
      <SettingsRow label="Breathes with the Music" controlWidth="auto" htmlFor="fog-breathe" description={<Desc>Brightens on the loud moments of a track.</Desc>}>
        <Switch id="fog-breathe" size="sm" checked={look.breathe} disabled={look.fog === "off" || look.fog === "still"} onCheckedChange={(breathe) => setBackdrop({ breathe })} />
      </SettingsRow>
      <SettingsRow label="Rain" controlWidth="auto" description={<Desc>Falls behind the page. Off when your system asks for less motion.</Desc>}>
        <SegmentedControl<RainLevel> size="sm" aria-label="Rain" options={RAIN_OPTIONS} value={rain} onValueChange={setRain} />
      </SettingsRow>
      <SettingsRow label="Ripples" controlWidth="auto" htmlFor="rain-ripples" description={<Desc>Drops landing along the bottom of the page.</Desc>}>
        <Switch id="rain-ripples" size="sm" checked={look.ripples} disabled={rain === "off"} onCheckedChange={(ripples) => setBackdrop({ ripples })} />
      </SettingsRow>
      {library && (
        <SettingsRow label="Library Opens On" controlWidth="auto" description={<Desc>Where the Library starts when the app opens, and where the logo goes.</Desc>}>
          <StartViewSelect value={start} />
        </SettingsRow>
      )}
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
