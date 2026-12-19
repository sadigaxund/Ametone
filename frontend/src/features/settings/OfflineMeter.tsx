import { Meter } from "my-you-eye";
import { fmtBytes } from "./format";

interface Props {
  kept: number;
  auto: number;
  budget: number;
  /** Free space on this disk (browser estimate), when known. */
  diskFree: number | null;
}

/** Storage & Offline usage: one bar, kept then automatic, against the budget. */
export function OfflineMeter({ kept, auto, budget, diskFree }: Props) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 py-3">
      <div className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold tabular-nums">{fmtBytes(kept + auto)} of {fmtBytes(budget)}</span>
        {diskFree != null && <span className="truncate text-xs text-muted">Free on this disk: {fmtBytes(diskFree)}</span>}
      </div>
      <Meter
        label="Offline Storage Used" max={budget} valueFormat={fmtBytes} segmentShape="round"
        items={[{ label: "Kept", value: kept, tone: "primary" }, { label: "Automatic", value: auto, tone: "muted" }]}
        legend legendSize="compact" legendTone="muted" legendValueTone="muted"
      />
    </div>
  );
}
