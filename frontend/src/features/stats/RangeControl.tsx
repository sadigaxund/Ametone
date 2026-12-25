import { SegmentedControl, type StatCardDelta } from "my-you-eye";
import type { StatsRange } from "@/api";

const RANGES = [
  { value: "week" as const, label: "Week" },
  { value: "month" as const, label: "Month" },
  { value: "year" as const, label: "Year" },
  { value: "all" as const, label: "All" },
];

/** Week, Month, Year, All: one choice for the whole tab. Its width is `--stats-range` (app.css), More's four times over. */
export function RangeControl({ value, onChange, label = "Range" }: { value: StatsRange; onChange: (r: StatsRange) => void; label?: string }) {
  return (
    <div className="stats-range">
      <SegmentedControl<StatsRange> size="sm" fullWidth aria-label={label} options={RANGES} value={value} onValueChange={onChange} />
    </div>
  );
}

/** Against the same number of days before: the arrow says more or less. */
export function change(now: number, before: number | null, fmt: (n: number) => string, range: StatsRange): StatCardDelta | undefined {
  if (before == null || range === "all") return undefined;
  const d = now - before;
  const direction = d > 0 ? "up" : d < 0 ? "down" : "flat";
  return { value: fmt(Math.abs(d)), direction };
}
