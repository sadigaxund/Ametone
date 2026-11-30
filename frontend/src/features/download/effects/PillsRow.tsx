import { Button, ScrollArea, Tooltip } from "my-you-eye";
import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { useEffects } from "@/stores/downloadEffects";
import { changeFx, turnAllOff } from "./fxActions";
import { activePills } from "./pills";

/**
 * Active effects (mock "M1 + count"), built like the Looks row above it: a 32px square at each end and 32px chips
 * between that scroll sideways. Left, the sliders square: pink-tinted while anything is on, with a count, so effects
 * past the fade are still announced. Each chip's x turns that effect off; the right square resets every effect.
 * Chips stay pink-tinted (what is on) while Looks stay neutral (what you can apply). The chip is app-drawn: Badge has
 * no control-height size (sadigaxund/my-you-eye#130), nor a corner-count size for the square (#134).
 */
export function PillsRow() {
  const fx = useEffects();
  const pills = activePills(fx);
  const on = pills.length > 0 && !fx.original;
  const label = fx.original ? "Original: all effects are bypassed" : on ? `${pills.length} active effect${pills.length === 1 ? "" : "s"}` : "No effects";
  return (
    <div className="flex min-w-0 items-start gap-2" role="group" aria-label="Active effects">
      <Tooltip content={label}>
        <span
          role="img" aria-label={label} tabIndex={0}
          className={`relative grid size-8 shrink-0 place-items-center rounded-ui ${on ? "bg-primary/15 text-primary" : "bg-secondary text-muted"}`}
        >
          <SlidersHorizontal aria-hidden className="size-4" />
          {on && (
            <span
              aria-hidden
              className="absolute -right-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.625rem] font-bold leading-none text-primary-fg tabular-nums ring-2 ring-surface"
            >
              {pills.length}
            </span>
          )}
        </span>
      </Tooltip>
      <ScrollArea orientation="horizontal" fade className="min-w-0 flex-1">
        <div className="flex w-max items-center gap-2 pb-1">
          {!on ? (
            <span className="flex h-8 items-center text-xs text-muted">{fx.original ? "Original: effects bypassed" : "No effects"}</span>
          ) : (
            pills.map((p) => (
              <span key={p.id} data-pill={p.id} className="flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-ui bg-primary/15 pl-3 pr-1.5 text-xs font-medium text-primary">
                {p.text}
                {/* A plain button: the library Button's backdrop blur shows as a dark square over the tint (sadigaxund/my-you-eye#131). */}
                <button
                  type="button" aria-label={`Turn off ${p.text}`} onClick={() => changeFx(p.reset)}
                  className="grid size-5 cursor-pointer place-items-center rounded-ui-sm hover:bg-primary/20 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              </span>
            ))
          )}
        </div>
      </ScrollArea>
      <Tooltip content="Reset all effects">
        <Button type="button" variant="secondary" size="sm" className="w-8 shrink-0 px-0" aria-label="Reset all effects" disabled={!on} onClick={turnAllOff}>
          <RotateCcw aria-hidden />
        </Button>
      </Tooltip>
    </div>
  );
}
