import { Meter } from "my-you-eye";
import { fmtBytes } from "./format";

interface Props {
  kept: number;
  auto: number;
  budget: number;
  /** The phone's free space, from the Android app; null where it is not known. */
  phoneFree: number | null;
}

/** Storage & Offline usage: one bar, kept then automatic, against the budget. */
export function OfflineMeter({ kept, auto, budget, phoneFree }: Props) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 py-3">
      <div className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold tabular-nums">{fmtBytes(kept + auto)} of {fmtBytes(budget)}</span>
        {phoneFree != null && <span className="truncate text-xs text-muted">Phone: {fmtBytes(phoneFree)} free</span>}
      </div>
      <Meter
        label="Offline Storage Used" max={budget} valueFormat={fmtBytes} remainderLabel="Budget Left" segmentShape="round"
        items={[{ label: "Kept", value: kept, tone: "primary" }, { label: "Automatic", value: auto, tone: "muted" }]}
        legend legendSize="compact" legendTone="muted" legendValueTone="muted"
      />
    </div>
  );
}
