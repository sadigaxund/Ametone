import { Badge, Button, ScrollArea, Tooltip } from "my-you-eye";
import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { useEffects } from "@/stores/downloadEffects";
import { changeFx, turnAllOff } from "./fxActions";
import { activePills } from "./pills";

/** Active effects, built like the Looks row: the sliders square with a count, a chip per effect with ×, and Reset all. */
export function PillsRow() {
  const fx = useEffects();
  const pills = activePills(fx);
  const on = pills.length > 0;
  const label = on ? `${pills.length} active effect${pills.length === 1 ? "" : "s"}` : "No effects";
  return (
    <div className="flex min-w-0 items-start gap-2" role="group" aria-label="Active effects">
      <Tooltip content={label}>
        <span
          role="img" aria-label={label} tabIndex={on ? 0 : undefined}
          className={`relative grid size-8 shrink-0 place-items-center rounded-ui ${on ? "bg-primary/15 text-primary" : "bg-secondary text-muted"}`}
        >
          <SlidersHorizontal aria-hidden className="size-4" />
          {on && (
            <Badge aria-hidden size="count" variant="primary" ringTone="surface" className="absolute -right-2 -top-2">{pills.length}</Badge>
          )}
        </span>
      </Tooltip>
      <ScrollArea orientation="horizontal" fade className="min-w-0 flex-1">
        <div className="flex w-max items-center gap-2 pb-1">
          {!on ? (
            <span className="flex h-8 items-center text-xs text-muted">No effects</span>
          ) : (
            pills.map((p) => (
              <Badge
                key={p.id} data-pill={p.id} size="control" variant="primary" tone="soft" className="shrink-0"
                removeIcon={<X aria-hidden className="size-3.5" />} removeLabel={`Turn off ${p.text}`} onRemove={() => changeFx(p.reset)}
              >
                {p.text}
              </Badge>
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
