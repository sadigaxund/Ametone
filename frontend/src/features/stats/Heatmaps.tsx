import type React from "react";
import { useIsMobile } from "@/util/useMediaQuery";
import { Box } from "./parts";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LEVEL = ["bg-secondary", "bg-primary/25", "bg-primary/50", "bg-primary/75", "bg-primary"];
const iso = (d: Date) => d.toLocaleDateString("en-CA");
const GAP = "gap-1"; // between cells, both heatmaps
/** The weekday column both heatmaps start with. */
const DAY_COL = "1.75rem";

function Legend({ steps }: { steps: { key: string; className?: string; style?: React.CSSProperties }[] }) {
  return (
    <div className="mt-2 flex items-center justify-end gap-1 text-[0.6875rem] text-muted">
      Less {steps.map((c) => <i key={c.key} className={`block size-2.5 rounded-[2px] ${c.className ?? ""}`} style={c.style} />)} More
    </div>
  );
}

/**
 * Every day of the last year (a phone shows the last 26 weeks): minutes listened, one pink ramp. The weeks share the
 * card's full width (square cells, fixed gaps) and every week has all 7 days, so the grid is a clean rectangle: the
 * days after today in the current week are drawn as empty days without a tooltip.
 */
// Year of days drawn here until my-you-eye ships a calendar heatmap (my-you-eye#139).
export function CalendarHeatmap({ calendar }: { calendar: [string, number][] }) {
  const mobile = useIsMobile();
  const weeks = mobile ? 26 : 53;
  const minutes = new Map(calendar);
  const max = Math.max(1, ...calendar.map(([, m]) => m));
  const today = new Date();
  const end = new Date(today);
  end.setDate(end.getDate() + (6 - ((today.getDay() + 6) % 7))); // to Sunday
  const start = new Date(end);
  start.setDate(start.getDate() - weeks * 7 + 1);
  const cells = [];
  const months: { col: number; label: string }[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = iso(d);
    const m = minutes.get(key) ?? 0;
    const future = d > today;
    const lv = future || m === 0 ? 0 : Math.min(4, 1 + Math.floor((m / max) * 3.999));
    if (d.getDate() === 1 || i === 0) months.push({ col: Math.floor(i / 7), label: d.toLocaleString("en", { month: "short" }) });
    cells.push(
      <i key={key} title={future ? undefined : `${d.toLocaleDateString("en", { day: "numeric", month: "short" })}: ${m ? `${m} min` : "No listening"}`}
        className={`block aspect-square rounded-[2px] ${LEVEL[lv]}`} />,
    );
  }
  // Weekday labels in the first column, then one column per week; rows take the height of the square cells.
  const cols = { gridTemplateColumns: `${DAY_COL} repeat(${weeks}, minmax(0, 1fr))` };
  return (
    <Box title="Every day this year" note="Minutes listened">
      <div className={`grid grid-flow-col grid-rows-7 items-center ${GAP}`} style={cols}>
        {DAYS.map((d) => <span key={d} className="text-[0.6875rem] leading-none text-muted">{d}</span>)}
        {cells}
      </div>
      <div className={`mt-1.5 grid gap-x-1 text-[0.6875rem] text-muted`} style={cols}>
        {monthMarks(months, weeks).map((m) => (
          <span key={m.col} className={`whitespace-nowrap ${m.end ? "text-end" : ""}`} style={{ gridColumn: `${m.col + 2} / span 3` }}>{m.label}</span>
        ))}
      </div>
      <Legend steps={LEVEL.map((c) => ({ key: c, className: c }))} />
    </Box>
  );
}

/**
 * Month labels 3 weeks wide, none overlapping. A month starting in the last 3 weeks (the current one, usually) is
 * pulled back to end on the last column, right-aligned, so the chart always names where it ends.
 */
function monthMarks(months: { col: number; label: string }[], weeks: number) {
  const out: { col: number; label: string; end?: boolean }[] = [];
  for (const m of months) {
    const mark: { col: number; label: string; end?: boolean } = m.col > weeks - 3 ? { ...m, col: weeks - 3, end: true } : m;
    const prev = out[out.length - 1];
    if (prev && mark.col - prev.col < 3) {
      if (!mark.end) continue;
      out.pop(); // the end label wins over a crowded neighbour
    }
    out.push(mark);
  }
  return out;
}

const PART = (h: number) => (h >= 5 && h < 12 ? "mornings" : h >= 12 && h < 17 ? "afternoons" : h >= 17 && h < 22 ? "evenings" : "nights");

/** Weekday x hour of day, all time: when you listen. */
const mix = (k: number) => `color-mix(in srgb, var(--color-primary) ${Math.round(k * 100)}%, var(--color-secondary))`;

export function WeekHours({ hours }: { hours: number[][] }) {
  const cols = { gridTemplateColumns: `${DAY_COL} repeat(24, minmax(0, 1fr))` };
  const max = Math.max(1, ...hours.flat());
  let best = [0, 0, -1];
  hours.forEach((row, d) => row.forEach((v, h) => v > best[2]! && (best = [d, h, v])));
  const note = best[2]! > 0 ? `${new Date(2024, 0, 1 + best[0]!).toLocaleString("en", { weekday: "long" })} ${PART(best[1]!)} lead` : "Nothing yet";
  return (
    <Box title="When you listen" note={note}>
      <div className={`grid min-w-0 items-center ${GAP}`} style={cols}>
        {hours.map((row, d) => [
          <span key={`l${d}`} className="text-[0.6875rem] leading-none text-muted">{DAYS[d]}</span>,
          ...row.map((v, h) => (
            <i key={`${d}-${h}`} title={`${DAYS[d]} ${String(h).padStart(2, "0")}:00: ${v} min`} className="block aspect-square rounded-[2px]"
              style={{ background: mix(v / max) }} />
          )),
        ])}
      </div>
      {/* Hour marks on the cell edges: 00:00 starts the first column, 24:00 ends the last. */}
      <div className="mt-1.5 grid gap-x-1 text-[0.6875rem] text-muted" style={cols}>
        {[0, 6, 12, 18].map((h) => <span key={h} className="whitespace-nowrap" style={{ gridColumn: `${h + 2} / span 3` }}>{String(h).padStart(2, "0")}:00</span>)}
        <span className="whitespace-nowrap text-end" style={{ gridColumn: "23 / span 3" }}>24:00</span>
      </div>
      <Legend steps={[0, 0.25, 0.5, 0.75, 1].map((k) => ({ key: String(k), style: { background: mix(k) } }))} />
    </Box>
  );
}
