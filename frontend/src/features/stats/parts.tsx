import type { ComponentProps, ReactNode } from "react";
import { Card, CardContent, Meter, StatGrid, type MeterItem } from "my-you-eye";
import { InfoTip } from "@/features/settings/InfoLabel";

/** How every row of stat tiles is laid out: two per line on a phone, four on a computer. */
const TILES = { tiles: "dashboard", columns: { base: 2, md: 4 }, gap: "2.5", labelWrap: "wrap", detailWrap: "wrap" } as const;

/** A row of number cards. Nothing in them is cut: words wrap, the number gets smaller where it would not fit (app.css). */
export function Tiles(props: Pick<ComponentProps<typeof StatGrid>, "items" | "columns">) {
  return <div data-tiles><StatGrid {...TILES} {...props} /></div>;
}

/** A thin proportional bar for a tile's footer; the parts are shares of 1. */
export function TileBar({ label, parts }: { label: string; parts: MeterItem[] }) {
  return <Meter label={label} max={1} height="0.375rem" segmentShape="round" valueFormat={(v) => pct(v)} items={parts.map((p) => ({ tone: "primary", ...p }))} />;
}

/** "41 h 12 m", "38 m". */
export function fmtListen(sec: number): string {
  if (sec > 0 && sec < 60) return "Under 1 m";
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} m` : `${m} m`;
}

/** "9 h 18 min", "42 min". */
export function fmtLong(sec: number): string {
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`;
}

export function fmtGb(bytes: number): string {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

export const pct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);

/** A card with a 28 px header row: bold title, an optional (i), a muted note (beside the title, under it where both do not fit, or `noteBelow` always on its own line), controls on the right. */
export function Box({ title, note, noteBelow, wrapNote, info, right, children, className = "" }: { title: string; note?: string; noteBelow?: boolean; wrapNote?: boolean; info?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={`min-w-0 ${className}`}>
      <CardContent size="md" className="flex h-full min-w-0 flex-col">
        <div className={`${noteBelow && note ? "mb-2" : "mb-2.5"} flex min-h-7 min-w-0 items-center flex-wrap gap-x-2.5`}>
          <b className="shrink-0 text-[0.9375rem]">{title}</b>
          {info && <InfoTip info={info} />}
          {note && !noteBelow && <span className={`${wrapNote ? "" : "truncate "}${right ? "grow basis-0 " : ""}text-xs text-muted`}>{note}</span>}
          {right && <span className="ms-auto">{right}</span>}
        </div>
        {noteBelow && note && <p className="m-0 -mt-1.5 mb-2.5 text-xs text-muted">{note}</p>}
        {children}
      </CardContent>
    </Card>
  );
}

/** Section title with an optional control on the right. */
export function SectionHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2.5">
      <h2 className="m-0 text-xl font-bold">{title}</h2>
      {children && <span className="ms-auto max-sm:basis-full">{children}</span>}
    </div>
  );
}

/** 12 thin bars (≤ 22 px) with a letter under each; values in the tooltip. */
/** Thin bars, one column each: 12 months, or the days of a week or a month. */
export function MonthBars({ values, labels, titles }: { values: number[]; labels: string[]; titles: string[] }) {
  const max = Math.max(1, ...values);
  const columns = { gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` };
  return (
    <div className="min-w-0">
      <div style={columns} className="grid h-27.5 items-end border-b border-border">
        {values.map((v, i) => (
          <i key={i} title={titles[i]} className="block min-h-0.5 w-[min(1.375rem,70%)] justify-self-center rounded-t bg-primary" style={{ height: `${(v / max) * 100}%` }} />
        ))}
      </div>
      <div style={columns} className="mt-1.5 grid text-center text-[0.6875rem] text-muted">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
    </div>
  );
}

/** A labelled horizontal bar row: name | track | value. */
export function BarRow({ name, value, frac, onClick }: { name: string; value: string; frac: number; onClick?: () => void }) {
  return (
    <div className="grid min-w-0 grid-cols-[3.75rem_minmax(0,1fr)_2rem] items-center gap-2.5 py-1 text-[0.8125rem]">
      <span className="truncate text-xs text-muted" title={name}>{name}</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-secondary" onClick={onClick}>
        <i className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(2, frac * 100)}%` }} />
      </span>
      <span className="text-right text-xs text-muted tabular-nums">{value}</span>
    </div>
  );
}

/** Month letters for the last 12 months ("2026-01" -> "J"). */
export const monthLetter = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleString("en", { month: "narrow" });
export const monthName = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleString("en", { month: "long", year: "numeric" });
