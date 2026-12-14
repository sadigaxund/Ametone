// Selection ticks. MediaRow has no selection mode yet. Upstream: sadigaxund/my-you-eye#174
import { Check } from "lucide-react";

/** A selecting row's right end: a filled or empty circle. A tap toggles the row; its padding makes the target 40 px
 *  without moving the circle. */
export function SelectTick({ selected, onToggle, name }: { selected: boolean; onToggle: () => void; name: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={selected ? `Unselect ${name}` : `Select ${name}`}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      className="grid shrink-0 cursor-pointer place-items-center rounded-full p-2 focus-visible:outline-2 focus-visible:outline-primary"
    >
      <span aria-hidden className={`grid size-6 place-items-center rounded-full border-2 ${selected ? "border-primary bg-primary text-primary-fg" : "border-border"}`}>
        {selected && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </button>
  );
}
