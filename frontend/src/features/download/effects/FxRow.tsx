import type { ReactNode } from "react";
import { Tooltip } from "my-you-eye";
import { Info } from "lucide-react";

/**
 * One row of the effects card (option A, approved 2026-11-29; columns revised 2026-11-30, mock R). Every tab uses
 * the same three columns, label (8.5rem: the longest name plus its (i)) | control | slot, and rows at least 40px tall, so switching tabs only swaps what is
 * inside the rows. The slot (2.5rem, the width of a 40px button) holds a slider's reset, centred, so the gap from
 * the track to the button equals the gap from the button to the card's edge. A control that is not a slider
 * (`wide`) spans the slot too, ending on the same edge. On a narrow card (the card's content under 28rem: phones, and
 * tablets with the cards side by side; a container query on the card) every label goes on its own line above its
 * control, so sliders and choices get the card's full width (mock N2).
 */
export const ROW_GRID =
  "grid min-h-10 grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-y-1 py-1 @md:grid-cols-[8.5rem_minmax(0,1fr)_2.5rem] @md:gap-y-0 @md:py-0";
/** The label cell: its own line above the control on a narrow card (mock N2), the first column on a wide one. */
export const LABEL_CELL = "col-span-2 flex min-w-0 items-center gap-1 pr-2 text-sm @md:col-span-1";

interface Props {
  label: string;
  /** A short explanation, behind an (i) next to the label. */
  hint?: string;
  /** The control spans the slot too (pills, selects, switches). */
  wide?: boolean;
  /** Slot content (a slider's reset, a save button); empty otherwise. */
  slot?: ReactNode;
  children: ReactNode;
}

export function FxRow({ label, hint, wide, slot, children }: Props) {
  return (
    <div className={ROW_GRID}>
      <span className={LABEL_CELL}>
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
      {!wide && <span className="flex justify-center">{slot}</span>}
    </div>
  );
}
