import type { ReactNode } from "react";
import { Card, CardContent } from "my-you-eye";

/** "41 h 12 m", "38 m". */
export function fmtListen(sec: number): string {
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

/** A number tile: label, big value, a muted line under it. */
export function Tile({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <Card className="min-w-0">
      <CardContent size="sm" className="flex min-w-0 flex-col">
        <span className="text-xs text-muted">{label}</span>
        <span className="truncate text-2xl font-extrabold tracking-tight tabular-nums">{value}</span>
        {children && <span className="truncate text-xs text-muted [&_b]:font-semibold [&_b]:text-fg">{children}</span>}
      </CardContent>
    </Card>
  );
}

/** A card with a 28 px header row: bold title, a muted note, optional controls on the right. */
export function Box({ title, note, right, children, className = "" }: { title: string; note?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={`min-w-0 ${className}`}>
      <CardContent size="md" className="flex h-full min-w-0 flex-col">
        <div className="mb-2.5 flex h-7 min-w-0 items-center gap-2.5">
          <b className="shrink-0 text-[0.9375rem]">{title}</b>
          {note && <span className="truncate text-xs text-muted">{note}</span>}
          {right && <span className="ms-auto">{right}</span>}
        </div>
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
export function MonthBars({ values, labels, titles }: { values: number[]; labels: string[]; titles: string[] }) {
  const max = Math.max(1, ...values);
  return (
    <div className="min-w-0">
      <div className="grid h-27.5 grid-cols-12 items-end border-b border-border">
        {values.map((v, i) => (
          <i key={i} title={titles[i]} className="block min-h-0.5 w-[min(1.375rem,70%)] justify-self-center rounded-t bg-primary" style={{ height: `${(v / max) * 100}%` }} />
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-12 text-center text-[0.6875rem] text-muted">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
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
