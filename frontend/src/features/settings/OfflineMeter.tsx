import { fmtBytes } from "./format";

interface Props {
  kept: number;
  auto: number;
  budget: number;
  /** Free space on this disk (browser estimate), when known. */
  diskFree: number | null;
}

/** Storage & Offline usage (Settings rework): one bar, kept (pink) then automatic (grey) against the budget. */
// Proportional parts with a legend, drawn here until my-you-eye ships a Meter (my-you-eye#138).
export function OfflineMeter({ kept, auto, budget, diskFree }: Props) {
  const pct = (n: number) => (budget > 0 ? Math.min(100, (n / budget) * 100) : 0);
  const free = Math.max(0, budget - kept - auto);
  return (
    <div className="flex min-w-0 flex-col gap-1.5 py-3">
      <div className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold tabular-nums">{fmtBytes(kept + auto)} of {fmtBytes(budget)}</span>
        {diskFree != null && <span className="truncate text-xs text-muted">Free on this disk: {fmtBytes(diskFree)}</span>}
      </div>
      <div
        role="meter" aria-label="Offline storage used" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={kept + auto}
        className="flex h-2 min-w-0 gap-0.5 overflow-hidden rounded-full bg-secondary"
      >
        {kept > 0 && <span className="h-full rounded-full bg-primary" style={{ width: `${pct(kept)}%` }} />}
        {auto > 0 && <span className="h-full rounded-full bg-muted" style={{ width: `${pct(auto)}%` }} />}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted">
        <Key className="bg-primary" label={`Kept ${fmtBytes(kept)}`} />
        <Key className="bg-muted" label={`Automatic ${fmtBytes(auto)}`} />
        <Key className="bg-secondary" label={`Free ${fmtBytes(free)}`} />
      </div>
    </div>
  );
}

function Key({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={`size-2 rounded-sm ${className}`} />
      {label}
    </span>
  );
}
