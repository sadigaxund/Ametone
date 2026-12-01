import { useIsMobile } from "@/util/useMediaQuery";
import { Box } from "./parts";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LEVEL = ["bg-secondary", "bg-primary/25", "bg-primary/50", "bg-primary/75", "bg-primary"];
const iso = (d: Date) => d.toLocaleDateString("en-CA");

/**
 * Every day of the last year (a phone shows the last 26 weeks): minutes listened, one pink ramp. The weeks share the
 * card's full width (square cells, fixed gaps) and every week has all 7 days, so the grid is a clean rectangle: the
 * days after today in the current week are drawn as empty days without a tooltip.
 */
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
  const cols = { gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` };
  return (
    <Box title="Every day this year" note="Minutes listened">
      <div className="grid grid-flow-col grid-rows-7 gap-[3px]" style={cols}>{cells}</div>
      <div className="mt-1.5 grid gap-x-[3px] text-[11px] text-muted" style={cols}>
        {months.filter((m, i) => (i === 0 || m.col - months[i - 1]!.col >= 3) && m.col <= weeks - 3).map((m) => (
          <span key={m.col} className="whitespace-nowrap" style={{ gridColumn: `${m.col + 1} / span 3` }}>{m.label}</span>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[11px] text-muted">
        Less {LEVEL.map((c) => <i key={c} className={`block size-2.5 rounded-[2px] ${c}`} />)} More
      </div>
    </Box>
  );
}

const PART = (h: number) => (h >= 5 && h < 12 ? "mornings" : h >= 12 && h < 17 ? "afternoons" : h >= 17 && h < 22 ? "evenings" : "nights");

/** Weekday x hour of day, all time: when you listen. */
export function WeekHours({ hours }: { hours: number[][] }) {
  const max = Math.max(1, ...hours.flat());
  let best = [0, 0, -1];
  hours.forEach((row, d) => row.forEach((v, h) => v > best[2]! && (best = [d, h, v])));
  const note = best[2]! > 0 ? `${new Date(2024, 0, 1 + best[0]!).toLocaleString("en", { weekday: "long" })} ${PART(best[1]!)} lead` : "Nothing yet";
  return (
    <Box title="When you listen" note={note}>
      <div className="grid min-w-0 grid-cols-[28px_repeat(24,minmax(0,1fr))] items-center gap-0.5">
        {hours.map((row, d) => [
          <span key={`l${d}`} className="text-[11px] text-muted">{DAYS[d]}</span>,
          ...row.map((v, h) => (
            <i key={`${d}-${h}`} title={`${DAYS[d]} ${String(h).padStart(2, "0")}:00: ${v} min`} className="block h-3.5 rounded-[2px]"
              style={{ background: `color-mix(in oklch, var(--color-primary) ${Math.round((v / max) * 100)}%, var(--color-secondary))` }} />
          )),
        ])}
      </div>
      <div className="mt-1 grid grid-cols-[28px_repeat(4,minmax(0,1fr))] text-[11px] text-muted">
        <span />{["00", "06", "12", "18"].map((h) => <span key={h}>{h}:00</span>)}
      </div>
    </Box>
  );
}
