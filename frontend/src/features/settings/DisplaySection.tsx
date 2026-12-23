import type { ReactNode } from "react";
import { SegmentedControl, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { PHONE_UI_QUERY, setUiScale, UI_SCALES, useUiScale, type UiScale } from "@/app/uiScale";
import { APP_BUILD } from "@/app/appBuild";
import { useMediaQuery } from "@/util/useMediaQuery";
import { RAIN_OPTIONS, ripplesOn, setRain, useRain, type RainLevel } from "@/app/rain";
import { setBackdrop, useBackdrop } from "@/features/backdrop/prefs";
import { setPerformance, usePerformance } from "@/app/performance";
import { LookPicker } from "./LookPicker";
import { LookRows } from "./LookRows";
import { AccentRows } from "./AccentRows";
import { ImageRows } from "./ImageRows";
import { SurfaceRows } from "./SurfaceRows";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

const SCALE_OPTIONS = UI_SCALES.map((v) => ({ value: v, label: v === "auto" ? "Auto" : `${v}%` }));

const PERFORMANCE = "Turns off the background, rain, blur and animations, so a slow device reacts faster. Your choices come back when you turn it off.";

/** Rows Performance Mode overrides: greyed in place with their choices. `last`: no line under them. */
function Overridden({ on, last, children }: { on: boolean; last?: boolean; children: ReactNode }) {
  return <div inert={on} data-overridden={on ? "" : undefined} className={`flex flex-col divide-y divide-border ${on ? "opacity-45" : ""} ${last ? "!border-b-0" : ""}`}>{children}</div>;
}

/** Display (this device): interface size, the fog and rain behind the page, its name in the device list, and whether the daily stories open by themselves. */
export function DisplaySection() {
  const scale = useUiScale();
  const phone = useMediaQuery(PHONE_UI_QUERY) || APP_BUILD;
  const rain = useRain();
  const look = useBackdrop();
  const plain = usePerformance((s) => s.on);
  return (
    <SettingsSection align="center" controlSize="auto" title="Display" controlWidth="lg" description="This device only.">
      {/* One control width through the section: selectors fill it; switches and Library Opens On keep their size.
          20rem, not 18: five equal cells must fit "100%" at the smaller Auto sizes (.dev/port/my-you-eye-notes.md). */}
      <SettingsRow label={<InfoLabel info={PERFORMANCE}>Performance Mode</InfoLabel>} controlWidth="auto" htmlFor="performance-mode" description={<Desc>For slow devices. No background, blur or motion.</Desc>}>
        <Switch id="performance-mode" size="sm" checked={plain} onCheckedChange={setPerformance} />
      </SettingsRow>
      {!phone && (
        <SettingsRow label="Interface Size" description={<Desc>Auto is larger on wide screens.</Desc>}>
          <SegmentedControl<UiScale> fullWidth size="sm" aria-label="Interface size" options={SCALE_OPTIONS} value={scale} onValueChange={setUiScale} />
        </SettingsRow>
      )}
      <Overridden on={plain} last={look.look === "none"}>
      {/* The Background row and its picture row read as one: no lines above, between or below them. */}
      <div className="!border-b-0">
        <SettingsRow label={<InfoLabel info="Off when your system asks for less motion. Cards stay solid, so text in them reads the same on every look.">Background</InfoLabel>} controlWidth="auto" description={<Desc>Behind the page.</Desc>}>
          <span />
        </SettingsRow>
        <LookPicker value={look.look} />
      </div>
      {look.look === "image" && <ImageRows />}
      {look.look !== "none" && look.look !== "image" && (
        <>
          <LookRows look={look.look} />
        </>
      )}
      </Overridden>
      <AccentRows />
      <Overridden on={plain}>
      <SurfaceRows />
      <SettingsRow label={<InfoLabel info="Off when your system asks for less motion.">Rain</InfoLabel>} description={<Desc>Falls behind the page.</Desc>}>
        <SegmentedControl<RainLevel> fullWidth size="sm" aria-label="Rain" options={RAIN_OPTIONS} value={rain} onValueChange={setRain} />
      </SettingsRow>
      {/* Its own row again; with Steady rain only. */}
      <SettingsRow label={<InfoLabel info="With Steady rain only.">Ripples</InfoLabel>} controlWidth="auto" htmlFor="rain-ripples" description={<Desc>Drops landing along the bottom.</Desc>}>
        <Switch id="rain-ripples" size="sm" checked={ripplesOn(rain, look.ripples)} disabled={rain !== "steady"} onCheckedChange={(ripples) => setBackdrop({ ripples })} />
      </SettingsRow>
      </Overridden>
    </SettingsSection>
  );
}
