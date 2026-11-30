import { Badge, Button, Tooltip } from "my-you-eye";
import { RotateCcw } from "lucide-react";
import { useEffects } from "@/stores/downloadEffects";
import { changeFx, turnAllOff } from "./fxActions";
import { activePills } from "./pills";
import { LABEL_CELL, ROW_GRID } from "./FxRow";

/**
 * Active effects in the effects grid (option X): "Active" in the label column, the pills (x turns one off), and
 * a Reset all icon in the reset column, which clears every effect. The tab ticks only pause a group; Original only
 * bypasses.
 */
export function PillsRow() {
  const fx = useEffects();
  const pills = activePills(fx);
  const any = pills.length > 0;
  return (
    <div className={ROW_GRID} role="group" aria-label="Active effects">
      <span className={`${LABEL_CELL} text-muted`}>Active</span>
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
