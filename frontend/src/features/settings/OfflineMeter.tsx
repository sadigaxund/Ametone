import type { CSSProperties } from "react";
import { Meter } from "my-you-eye";
import { fmtBytes } from "./format";

interface Props {
  kept: number;
  auto: number;
  /** What the kept tracks need beyond the budget. */
  waiting: number;
  budget: number;
  /** The phone's free space, from the Android app; null where it is not known. */
  phoneFree: number | null;
}

/** Storage & Offline usage: one bar against the budget, filled to its end in the warning colour while tracks wait for
 *  space. The four numbers under it are always there. */
export function OfflineMeter({ kept, auto, waiting, budget, phoneFree }: Props) {
  const used = kept + auto, left = Math.max(0, budget - used), full = waiting > 0;
  const numbers = [
    { label: "Kept", value: kept, dot: "bg-primary" },
    { label: "Automatic", value: auto, dot: "bg-muted" },
    { label: "Budget Left", value: left, dot: "border border-muted" },
    { label: "Waiting", value: waiting, dot: full ? "bg-warning" : "border border-muted", tone: full ? "text-warning" : "" },
  ];
  return (
    <div className="flex min-w-0 flex-col gap-1.5 py-3">
      <div className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
        <span className={`font-semibold tabular-nums ${full ? "text-warning" : ""}`}>{fmtBytes(used)} of {fmtBytes(budget)}</span>
        {phoneFree != null && <span className="truncate text-xs text-muted">Phone: {fmtBytes(phoneFree)} free</span>}
      </div>
      {/* The library's Meter has no warning tone: its first chart colour is that here. */}
      <Meter
        style={{ "--color-chart-1": "var(--color-warning)" } as CSSProperties}
        label="Offline Storage Used" max={Math.max(budget, used)} valueFormat={fmtBytes} remainderLabel="Budget Left" segmentShape="round"
        items={[{ label: "Kept", value: kept, tone: "primary" }, { label: "Automatic", value: auto, tone: "muted" }, { label: "Waiting", value: full ? left : 0, tone: "chart-1" }]}
      />
      <dl className="relative m-0 grid grid-cols-2 gap-x-6 gap-y-1.5 pt-1 text-xs text-muted sm:gap-x-10">
        <i aria-hidden className="absolute bottom-0 left-1/2 top-1 w-px bg-border" />
        {numbers.map((n) => (
          <div key={n.label} className={`flex min-w-0 items-center gap-1.5 ${n.tone ?? ""}`}>
            <i aria-hidden className={`block size-2 shrink-0 rounded-full ${n.dot}`} />
            <dt className="truncate">{n.label}</dt>
            <dd className="m-0 ms-auto whitespace-nowrap tabular-nums">{fmtBytes(n.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
