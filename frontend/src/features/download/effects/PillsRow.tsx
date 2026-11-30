import { Badge, Button, Tooltip } from "my-you-eye";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useEffects } from "@/stores/downloadEffects";
import { changeFx, turnAllOff } from "./fxActions";
import { activePills } from "./pills";

/**
 * Active effects in the effects grid (option X): a sliders icon in the label column (tile, pink-tinted while any
 * effect is on; tooltip "Active effects"; on a narrow card it stays on the pills' line), the pills (x turns one off), and
 * a Reset all icon in the reset column, which clears every effect. The tab ticks only pause a group; Original only
 * bypasses.
 */
export function PillsRow() {
  const fx = useEffects();
  const pills = activePills(fx);
  const any = pills.length > 0;
  return (
    <div
      className="grid min-h-10 grid-cols-[2.25rem_minmax(0,1fr)_2.5rem] items-center @md:grid-cols-[8.5rem_minmax(0,1fr)_2.5rem]"
      role="group" aria-label="Active effects"
    >
      <Tooltip content="Active effects">
        <span
          role="img" aria-label="Active effects" tabIndex={0}
          className={`grid size-7 place-items-center rounded-ui ${any && !fx.original ? "bg-primary/15 text-primary" : "bg-secondary text-muted"}`}
        >
          <SlidersHorizontal aria-hidden className="size-4" />
        </span>
      </Tooltip>
      <div className="flex min-w-0 flex-wrap items-center gap-2 py-1">
        {fx.original ? (
          <span className="text-xs text-muted">Original: all effects are bypassed</span>
        ) : !any ? (
          <span className="text-xs text-muted">No effects</span>
        ) : (
          pills.map((p) => (
            <Badge key={p.id} variant="primary" tone="soft" data-pill={p.id} removeLabel={`Turn off ${p.text}`} onRemove={() => changeFx(p.reset)}>
              {p.text}
            </Badge>
          ))
        )}
      </div>
      <span className="flex justify-center">
        <Tooltip content="Reset all effects">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Reset all effects" disabled={!any} onClick={turnAllOff}>
            <RotateCcw aria-hidden />
          </Button>
        </Tooltip>
      </span>
    </div>
  );
}
