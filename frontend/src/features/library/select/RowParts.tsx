// Selection ticks. MediaRow has no selection mode yet. Upstream: sadigaxund/my-you-eye#174
import { Check } from "lucide-react";

/**
 * A selecting row's right end (rows never move, mock S1): filled when picked, an empty circle when not. A tap on it
 * toggles the row like a tap on the row (owner 2026-12-11); the button's padding takes the place of the old margin,
 * so the circle sits where it did and the target is 40 px.
 */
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
