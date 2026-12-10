// Selection ticks. MediaRow has no selection mode yet. Upstream: sadigaxund/my-you-eye#174
import { Check } from "lucide-react";

/** A selecting row's right end (rows never move, mock S1): filled when picked, an empty circle when not. */
export function SelectTick({ selected }: { selected: boolean }) {
  return (
    <span aria-hidden className={`mx-2 grid size-6 shrink-0 place-items-center rounded-full border-2 ${selected ? "border-primary bg-primary text-primary-fg" : "border-border"}`}>
      {selected && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  );
}
