import type { ReactNode } from "react";
import { InfoTip } from "@/features/settings/InfoLabel";

/** One row of the effects card: label (8.5rem) | control | slot (2.5rem, a slider's reset), at least 40 px tall;
 *  `wide` controls span the slot. On a card under 28rem each label sits above its control. */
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
          <InfoTip info={hint} />
        )}
      </span>
      <div className={wide ? "col-span-2 min-w-0" : "min-w-0"}>{children}</div>
      {!wide && <span className="flex justify-center">{slot}</span>}
    </div>
  );
}
