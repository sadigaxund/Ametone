import { SegmentedControl, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { useServerSaveMode } from "@/app/configStore";
import { setDailyStories, useDailyStories } from "@/features/stats/stories/prefs";
import { setUiScale, UI_SCALES, useUiScale, type UiScale } from "@/app/uiScale";
import { setRain, useRain, type RainLevel } from "@/app/rain";
import { setBackdrop, useBackdrop, type FogColours, type FogMode, type ReactMode } from "@/features/backdrop/prefs";
import { LookPicker } from "./LookPicker";
import { StartViewPicker } from "./StartViewPicker";
import { AccentRows } from "./AccentRows";
import { ImageRows } from "./ImageRows";
import { useStartView } from "@/features/library/startView";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";
import { DeviceNameRow, useDeviceNameInAccount } from "./DeviceNameRow";

const RAIN_OPTIONS = [{ value: "off", label: "Off" }, { value: "drizzle", label: "Drizzle" }, { value: "steady", label: "Steady" }] as const satisfies readonly { value: RainLevel; label: string }[];
const FOG_OPTIONS = [{ value: "still", label: "Still" }, { value: "glow", label: "Glow" }, { value: "mist", label: "Mist" }] as const satisfies readonly { value: FogMode; label: string }[];
const REACT_OPTIONS = [{ value: "off", label: "Off" }, { value: "gently", label: "Gently" }, { value: "bands", label: "Bands" }] as const satisfies readonly { value: ReactMode; label: string }[];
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
    <SettingsSection title="Display" controlWidth="lg" className="[--width-settings-control-lg:20rem]" description="This device only.">
      {/* One control width through the section (owner, 2026-12-04): selectors fill it; switches and Library Opens On keep their size.
          20rem, not 18: five equal cells must fit "100%" at the smaller Auto sizes (.dev/port/my-you-eye-notes.md). */}
      <SettingsRow label="Interface Size" description={<Desc>Auto is larger on wide screens.</Desc>}>
        <SegmentedControl<UiScale> fullWidth size="sm" aria-label="Interface size" options={SCALE_OPTIONS} value={scale} onValueChange={setUiScale} />
      </SettingsRow>
      {/* The Background row and its picture row read as one: no lines above, between or below them (owner, 2026-12-04). */}
      <div className="!border-b-0">
        <SettingsRow label={<InfoLabel info="Off when your system asks for less motion. Cards stay solid, so text reads the same on every look.">Background</InfoLabel>} controlWidth="auto" description={<Desc>Behind the page.</Desc>}>
          <span />
        </SettingsRow>
        <LookPicker value={look.look} />
      </div>
      {look.look === "fog" && (
        <SettingsRow label={<InfoLabel info="Still stays put, Glow drifts slowly, Mist flows.">Fog Style</InfoLabel>} description={<Desc>How the fog moves.</Desc>}>
          <SegmentedControl<FogMode> fullWidth size="sm" aria-label="Fog style" options={FOG_OPTIONS} value={look.fog} onValueChange={(fog) => setBackdrop({ fog })} />
        </SettingsRow>
      )}
      {look.look === "image" && <ImageRows />}
      {look.look !== "none" && look.look !== "image" && (
        <>
          <SettingsRow label="Colours" description={<Desc>Rain Blue, or the playing track&apos;s cover.</Desc>}>
            <SegmentedControl<FogColours> fullWidth size="sm" aria-label="Background colours" options={COLOUR_OPTIONS} value={look.colours} onValueChange={(colours) => setBackdrop({ colours })} />
          </SettingsRow>
          <SettingsRow label={<InfoLabel info="Gently: the whole look brightens on loud moments. Bands: lows, mids and highs each move their own part (the deep, middle and bright clouds, ribbons or lines).">Reacts To Music</InfoLabel>} description={<Desc>While a track plays.</Desc>}>
            <SegmentedControl<ReactMode> fullWidth size="sm" aria-label="Reacts to music" options={REACT_OPTIONS} value={look.react} onValueChange={(react) => setBackdrop({ react })} />
          </SettingsRow>
        </>
      )}
      <AccentRows />
      <SettingsRow label={<InfoLabel info="Off when your system asks for less motion.">Rain</InfoLabel>} description={<Desc>Falls behind the page.</Desc>}>
        <SegmentedControl<RainLevel> fullWidth size="sm" aria-label="Rain" options={RAIN_OPTIONS} value={rain} onValueChange={setRain} />
      </SettingsRow>
      <SettingsRow label="Ripples" controlWidth="auto" htmlFor="rain-ripples" description={<Desc>Drops landing along the bottom.</Desc>}>
        <Switch id="rain-ripples" size="sm" checked={look.ripples} disabled={rain === "off"} onCheckedChange={(ripples) => setBackdrop({ ripples })} />
      </SettingsRow>
      {library && !nameInAccount && <DeviceNameRow />}
      {library && (
        <SettingsRow label="Library Opens On" controlWidth="auto" description={<Desc>Also where the logo takes you.</Desc>}>
          <StartViewPicker value={start} />
        </SettingsRow>
      )}
      {library && (
        <SettingsRow label={<InfoLabel info="Full screen, on the first open of the day. They are always in Stats too.">Daily Stories</InfoLabel>} controlWidth="auto" htmlFor="daily-stories" description={<Desc>On the first open of the day.</Desc>}>
          <Switch id="daily-stories" size="sm" checked={stories} onCheckedChange={setDailyStories} />
        </SettingsRow>
      )}
    </SettingsSection>
  );
}
