import { useState } from "react";
import { RangeSlider, type RangeSliderOverlay } from "my-you-eye";
import { fmt } from "./data";
import { Case, KitSection } from "./KitSection";

const DURATION = 213;
const SILENCE: RangeSliderOverlay[] = [
  { from: 0, to: 6, tone: "muted" },
  { from: 205, to: DURATION, tone: "muted" },
];
const OVERLAP: RangeSliderOverlay[] = [
  { from: 20, to: 70, tone: "warning" },
  { from: 50, to: 120, tone: "danger" },
  { from: 100, to: 180, tone: "primary" },
];

export function RangeKit() {
  const [a, setA] = useState<[number, number]>([6, 205]);
  const [marker, setMarker] = useState(42);
  const [b, setB] = useState<[number, number]>([40, 50]);
  const [c, setC] = useState<[number, number]>([0, 3600]);
  return (
    <KitSection
      title="RangeSlider"
      note="Drag thumbs, arrow keys (+/- step), PageUp/PageDown, Home/End. Clicking the track seeks the marker."
    >
      <Case label={`Trim with silence overlays, playhead, min gap 10 s (${fmt(a[0])} to ${fmt(a[1])}, playhead ${fmt(marker)})`}>
        <RangeSlider
          min={0} max={DURATION} step={1} minGap={10} value={a} onValueChange={setA}
          overlays={SILENCE} marker={marker} onSeek={setMarker} formatValue={fmt}
          thumbLabels={["Start time", "End time"]}
        />
      </Case>
      <Case label="Three overlapping overlays, no seek (track click moves nearest thumb)">
        <RangeSlider min={0} max={DURATION} value={b} onValueChange={setB} overlays={OVERLAP} formatValue={fmt} />
      </Case>
      <Case label={`One hour, step 5 s (${fmt(c[0])} to ${fmt(c[1])})`}>
        <RangeSlider min={0} max={3600} step={5} value={c} onValueChange={setC} formatValue={fmt} marker={null} />
      </Case>
      <Case label="Disabled">
        <RangeSlider min={0} max={DURATION} value={[30, 90]} onValueChange={() => {}} disabled formatValue={fmt} />
      </Case>
    </KitSection>
  );
}
