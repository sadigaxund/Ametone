import { SegmentedControl, SettingsRow, Slider } from "my-you-eye";
import { setBackdrop, useBackdrop } from "@/features/backdrop/prefs";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

type Accent = "rain" | "image" | "cover" | "rgb" | "custom";

/** Settings › Display › Colour (docs/plan.md 15.8): one colour for the accent, the logo and the backdrop: Rain Blue,
 *  From the Image (with the image look), From the Cover (the playing track's), RGB (round the colour wheel), or Custom. */
export function AccentRows() {
  const look = useBackdrop((s) => s.look);
  const accent = useBackdrop((s) => s.accent);
  const hue = useBackdrop((s) => s.accentHue);
  const withImage = look === "image";
  const options: { value: Accent; label: string }[] = [
    // Short, so four fit across a phone (owner, 2026-12-06): Native is Rain Blue, the app's own colour.
    { value: "rain", label: "Native" },
    ...(withImage ? [{ value: "image" as const, label: "Image" }] : []),
    { value: "cover", label: "Cover" },
    { value: "rgb", label: "RGB" },
    { value: "custom", label: "Custom" },
  ];
  // From the Image without the image look shows (and behaves) as Rain Blue; the choice comes back with the image.
  const shown: Accent = accent === "image" && !withImage ? "rain" : accent;
  return (
    <>
      <SettingsRow
        label={<InfoLabel info="The highlight colour, the logo and the background move together. Only the hue changes for the highlight, so text on it always reads. Native is Rain Blue, the app's own. Image takes the picture's colours, Cover the playing track's (a colourless one keeps Native). RGB goes slowly round the colour wheel, once every 10 minutes.">Colour</InfoLabel>}
        description={<Desc>Highlights, logo and background.</Desc>}
      >
        <SegmentedControl<Accent> fullWidth size="sm" aria-label="Colour" options={options} value={shown} onValueChange={(a) => setBackdrop({ accent: a })} />
      </SettingsRow>
      {accent === "custom" && (
        <SettingsRow label="Hue" description={<Desc>Around the colour wheel.</Desc>}>
          <Slider size="sm" aria-label="Hue" min={0} max={359} step={1} value={hue} formatValue={(v) => `${Math.round(v)}°`} onValueChange={(accentHue) => setBackdrop({ accentHue })} />
        </SettingsRow>
      )}
    </>
  );
}
