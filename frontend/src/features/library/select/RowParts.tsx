// MediaRow has no selection mode yet. Upstream: sadigaxund/my-you-eye#174
import { Check } from "lucide-react";

/** A selecting row's right end (rows never move, mock S1): filled when picked, an empty circle when not. */
export function SelectTick({ selected }: { selected: boolean }) {
  return (
    <span aria-hidden className={`mx-2 grid size-6 shrink-0 place-items-center rounded-full border-2 ${selected ? "border-primary bg-primary text-primary-fg" : "border-border"}`}>
      {selected && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  );
}

/**
 * A computer's way in: hovering a row shows a checkbox on its cover. The row is `group/row` and the parent of this is
 * `relative` around the MediaRow, whose cover sits 7 px in (48 px square; 36 px for `size="sm"`).
 */
export function HoverCheck({ label, onPick, size = "md" }: { label: string; onPick: () => void; size?: "md" | "sm" }) {
  return (
    <button
      type="button" aria-label={label} onClick={onPick}
      className={`pointer-events-none absolute left-[7px] top-1/2 grid -translate-y-1/2 cursor-pointer place-items-center rounded-ui-sm bg-bg/70 opacity-0 transition-opacity duration-(--duration-fast) focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring [@media(hover:hover)]:group-hover/row:pointer-events-auto [@media(hover:hover)]:group-hover/row:opacity-100 ${size === "sm" ? "size-9" : "size-12"}`}
    >
      <span aria-hidden className={`rounded-full border-2 border-fg/80 ${size === "sm" ? "size-5" : "size-6"}`} />
    </button>
  );
}
