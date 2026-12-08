import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "my-you-eye";

/** Touch screens have no hover: there the (i) opens on a tap instead of showing a tooltip. */
const touch = () => typeof matchMedia !== "undefined" && matchMedia("(hover: none)").matches;

/**
 * A setting's name with an (i) that holds the longer explanation (settings rule D2: one short line in view). The (i)
 * is its own button, so a tap on it never toggles the switch its label belongs to (a button inside a label does not
 * activate the label's control), and the tap does not reach the row.
 */
export function InfoLabel({ children, info }: { children: ReactNode; info: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {children}
      <InfoTip info={info} />
    </span>
  );
}

/** The (i) alone: a tooltip on hover, a small popup on a tap (touch screens). `children` replaces the (i) (a role badge). */
export function InfoTip({ info, children }: { info: string; children?: ReactNode }) {
  const trigger = (
    <button
      type="button" aria-label={info} className={children ? "inline-flex shrink-0" : "-m-1 inline-flex shrink-0 p-1 text-muted"}
      onClick={(e) => e.stopPropagation()}
    >
      {children ?? <Info aria-hidden className="size-3.5" />}
    </button>
  );
  return touch() ? (
    <Popover>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent side="top" className="w-64 max-w-[calc(100vw-2rem)]">
        <p className="m-0 text-sm">{info}</p>
      </PopoverContent>
    </Popover>
  ) : (
    <Tooltip content={info}>{trigger}</Tooltip>
  );
}
