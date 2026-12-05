import { SegmentedControl, SettingsRow, Slider } from "my-you-eye";
import { accentColour } from "@/features/backdrop/accent";
import { setBackdrop, useBackdrop } from "@/features/backdrop/prefs";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

type Accent = "rain" | "image" | "custom";

/** Settings › Display › Accent (docs/plan.md 15.7): Rain Blue, From the Image (with the image look), or Custom. */
export function AccentRows() {
  const look = useBackdrop((s) => s.look);
  const accent = useBackdrop((s) => s.accent);
  const hue = useBackdrop((s) => s.accentHue);
  const withImage = look === "image";
  const options: { value: Accent; label: string }[] = [
    { value: "rain", label: "Rain Blue" },
    ...(withImage ? [{ value: "image" as const, label: "From Image" }] : []),
    { value: "custom", label: "Custom" },
  ];
  // From the Image without the image look shows (and behaves) as Rain Blue; the choice comes back with the image.
  const shown: Accent = accent === "image" && !withImage ? "rain" : accent;
  return (
    <>
      <SettingsRow
        label={<InfoLabel info="Only the hue changes; lightness and strength stay the same, so text on it always reads. From Image takes the picture's main hue (a colourless picture keeps Rain Blue).">Accent</InfoLabel>}
        description={<Desc>The app&apos;s highlight colour.</Desc>}
      >
        <SegmentedControl<Accent> fullWidth size="sm" aria-label="Accent" options={options} value={shown} onValueChange={(a) => setBackdrop({ accent: a })} />
      </SettingsRow>
      {accent === "custom" && (
        <SettingsRow label="Hue" description={<Desc>Around the colour wheel.</Desc>}>
          <div className="flex flex-col gap-1.5">
            <Slider size="sm" aria-label="Accent hue" min={0} max={359} step={1} value={hue} formatValue={(v) => `${Math.round(v)}°`} onValueChange={(accentHue) => setBackdrop({ accentHue })} />
            <span aria-hidden className="h-1.5 rounded-full" style={{ background: `linear-gradient(to right, ${Array.from({ length: 13 }, (_, i) => accentColour(i * 30)).join(", ")})` }} />
          </div>
        </SettingsRow>
      )}
    </>
  );
}
