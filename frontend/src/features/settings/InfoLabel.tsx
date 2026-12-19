import { useEffect, useId, type ReactNode } from "react";
import { create } from "zustand";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "my-you-eye";

/** Touch screens have no hover: there the (i) opens on a tap instead of showing a tooltip. */
const touch = () => typeof matchMedia !== "undefined" && matchMedia("(hover: none)").matches;

/** The one (i) popup that is open: opening another closes it. */
const useOpenInfo = create<{ id: string | null }>(() => ({ id: null }));
const closeInfo = (id: string) => useOpenInfo.setState((s) => (s.id === id ? { id: null } : s));

/** A setting's name with an (i) for the longer explanation. The (i) is its own button, so a tap on it never toggles the
 *  label's switch. */
export function InfoLabel({ children, info }: { children: ReactNode; info: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {children}
      <InfoTip info={info} />
    </span>
  );
}

/** The (i) alone: a tooltip on hover, a small popup on a tap (touch screens). `children` replaces the (i) (a role badge);
 *  a line break in `info` shows as one (options of a list each on their own line, VIS-27). `popup`: what the popup shows instead of the plain text. */
export function InfoTip({ info, children, popup }: { info: string; children?: ReactNode; popup?: ReactNode }) {
  // Shared, not each its own: the trigger keeps its tap to itself (the row must not react), so an open popup never
  // hears a tap on another (i) and stayed open beside it.
  const id = useId();
  const open = useOpenInfo((s) => s.id === id);
  useEffect(() => () => closeInfo(id), [id]);
  // Each point of a list is its own block, so its lines come out even (VIS-38).
  const text = info.includes("\n") ? info.split("\n").map((line, i) => <span key={i} className="block">{line}</span>) : info;
  const trigger = (
    <button
      type="button" aria-label={info} data-hit className={children ? "relative inline-flex shrink-0" : "relative -m-1 inline-flex shrink-0 p-1 text-muted"}
      onClick={(e) => e.stopPropagation()}
    >
      {children ?? <Info aria-hidden className="size-3.5" />}
    </button>
  );
  return touch() ? (
    <Popover open={open} onOpenChange={(on) => (on ? useOpenInfo.setState({ id }) : closeInfo(id))}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      {/* No focus back to the (i) on closing: the popup opening in its place would take that for leaving it, and close. */}
      <PopoverContent side="top" className="w-64 max-w-[calc(100vw-2rem)]" onCloseAutoFocus={(e) => e.preventDefault()}>
        {popup ?? <p className="m-0 text-sm">{text}</p>}
      </PopoverContent>
    </Popover>
  ) : (
    <Tooltip content={info}>{trigger}</Tooltip>
  );
}
