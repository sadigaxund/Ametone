import type React from "react";
import { CalendarHeatmap as Calendar } from "my-you-eye";
import { useIsMobile } from "@/util/useMediaQuery";
import { Box } from "./parts";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** The weekday column, as wide as the calendar's. */
const DAY_COL = "1.75rem";

function Legend({ steps }: { steps: { key: string; className?: string; style?: React.CSSProperties }[] }) {
  return (
    <div className="mt-2 flex items-center justify-end gap-1 text-[0.6875rem] text-muted">
      Less {steps.map((c) => <i key={c.key} className={`block size-2.5 rounded-[2px] ${c.className ?? ""}`} style={c.style} />)} More
    </div>
  );
}

/** Minutes on every day of the last year (26 weeks on a phone), listened or studied. Every week has 7 cells; days after today are
 *  empty and have no tooltip. */
export function CalendarHeatmap({ calendar, word = "listened" }: { calendar: [string, number][]; word?: "listened" | "studied" }) {
  const weeks = useIsMobile() ? 26 : 53;
  return (
    <Box title="Every Day This Year" note={`Minutes ${word}`}>
      <Calendar
        label={word === "studied" ? "Minutes Studied Every Day" : "Minutes Listened Every Day"} locale="en" values={calendar} weeks={weeks} max={Math.max(1, ...calendar.map(([, m]) => m))}
        valueFormat={(m) => (m ? `${m} min` : word === "studied" ? "No study" : "No listening")}
        fluid minCell={0.25} maxCell={Infinity} minRow={0.6875} gap={0.25} cellBorder={false} labelSize="2xs" levels={[0, 0.25, 0.5, 0.75, 1]}
        weekdays="all" monthLabels="below" startLabel endLabel trailing="empty" legend
      />
    </Box>
  );
}

const PART = (h: number) => (h >= 5 && h < 12 ? "mornings" : h >= 12 && h < 17 ? "afternoons" : h >= 17 && h < 22 ? "evenings" : "nights");

const mix = (k: number) => `color-mix(in srgb, var(--color-primary) ${Math.round(k * 100)}%, var(--color-secondary))`;

/** Weekday x hour of day, all time: when you listen, or study. */
export function WeekHours({ hours, title = "When You Listen" }: { hours: number[][]; title?: string }) {
  const cols = { gridTemplateColumns: `${DAY_COL} repeat(24, minmax(0, 1fr))` };
  const max = Math.max(1, ...hours.flat());
  let best = [0, 0, -1];
  hours.forEach((row, d) => row.forEach((v, h) => v > best[2]! && (best = [d, h, v])));
  const note = best[2]! > 0 ? `${new Date(2024, 0, 1 + best[0]!).toLocaleString("en", { weekday: "long" })} ${PART(best[1]!)} lead` : "Nothing yet";
  return (
    <Box title={title} note={note}>
      <div className="grid min-w-0 items-center gap-1" style={cols}>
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
