import type { ReactNode } from "react";
import { Tooltip } from "my-you-eye";
import { Info } from "lucide-react";

/**
 * One row of the effects card (option A, approved 2026-11-29). Every tab uses the same four columns —
 * label | control | value | reset — and rows at least 40px tall, so switching tabs only swaps what is inside
 * the rows and the eye always finds a control in the same place. A control that is not a slider (`wide`)
 * spans the control and value columns, ending where the value text ends.
 */
export const ROW_GRID = "grid min-h-10 grid-cols-[6.5rem_minmax(0,1fr)_3.75rem_1.5rem] items-center gap-x-2";

interface Props {
  label: string;
  /** A short explanation, behind an (i) next to the label. */
  hint?: string;
  /** The control spans the value column too (pills, selects, switches). */
  wide?: boolean;
  /** Value text for a slider, shown right after the track. */
  value?: string;
  /** The reset button (sliders); its column is kept empty otherwise. */
  reset?: ReactNode;
  children: ReactNode;
}

export function FxRow({ label, hint, wide, value, reset, children }: Props) {
  return (
    <div className={ROW_GRID}>
      <span className="flex min-w-0 items-center gap-1 text-sm">
        <span className="truncate">{label}</span>
        {hint && (
          <Tooltip content={hint}>
            <span tabIndex={0} role="img" aria-label={hint} className="inline-flex shrink-0 text-muted">
              <Info aria-hidden className="size-3.5" />
            </span>
          </Tooltip>
        )}
      </span>
      <div className={wide ? "col-span-2 min-w-0" : "min-w-0"}>{children}</div>
      {!wide && <span className="truncate text-xs tabular-nums text-muted">{value}</span>}
      <span className="flex justify-center">{reset}</span>
    </div>
  );
}
