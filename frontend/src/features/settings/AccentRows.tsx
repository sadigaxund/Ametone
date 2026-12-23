import { SegmentedControl, SettingsRow, Slider } from "my-you-eye";
import { usePerformance } from "@/app/performance";
import { setBackdrop, useBackdrop, type Colour } from "@/features/backdrop/prefs";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

const COLOUR_INFO =
  "The colour of buttons, the logo and the background.\n• Native: the app's own blue.\n• Cover: from the song that plays.\n• RGB: slowly goes through all colours.\n• Custom: a colour you pick.";

/** Settings › Display › Colour: one colour for the accent, the logo and the backdrop: Rain Blue,
 *  From the Cover (the playing track's), RGB (round the colour wheel), or Custom. */
export function AccentRows() {
  const accent = useBackdrop((s) => s.accent);
  const still = usePerformance((s) => s.on);
  const hue = useBackdrop((s) => s.accentHue);
  const options: { value: Colour; label: string; disabled?: boolean }[] = [
    // Short, so four fit across a phone: Native is Rain Blue, the app's own colour.
    { value: "rain", label: "Native" },
    { value: "cover", label: "Cover" },
    { value: "rgb", label: "RGB", disabled: still },
    { value: "custom", label: "Custom" },
  ];
  return (
    <>
      <SettingsRow
        label={<InfoLabel info={COLOUR_INFO}>Colour</InfoLabel>}
        description={<Desc>Highlights, logo and background.</Desc>}
      >
        <SegmentedControl<Colour> fullWidth size="sm" aria-label="Colour" options={options} value={accent} onValueChange={(a) => setBackdrop({ accent: a })} />
      </SettingsRow>
      {accent === "custom" && (
        <SettingsRow controlSize="wide" label="Hue" description={<Desc>Around the colour wheel.</Desc>}>
          <Slider size="sm" aria-label="Hue" min={0} max={359} step={1} value={hue} formatValue={(v) => `${Math.round(v)}°`} onValueChange={(accentHue) => setBackdrop({ accentHue })} />
        </SettingsRow>
      )}
    </>
  );
}
