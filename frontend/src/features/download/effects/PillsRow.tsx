import { Badge, Button } from "my-you-eye";
import { X } from "lucide-react";
import { useEffects } from "@/stores/downloadEffects";
import { changeFx, turnAllOff } from "./fxActions";
import { activePills } from "./pills";

/** The effects that currently change the sound; the x on a pill turns that one off. */
export function PillsRow() {
  const fx = useEffects();
  const pills = activePills(fx);
  return (
    <div className="flex min-h-8 min-w-0 flex-wrap items-center gap-2" role="group" aria-label="Active effects">
      <span className="text-xs font-medium text-muted">On</span>
      {fx.original ? (
        <span className="text-xs text-muted">Original: all effects are bypassed</span>
      ) : pills.length === 0 ? (
        <span className="text-xs text-muted">No effects</span>
      ) : (
        <>
          {pills.map((p) => (
            <Badge key={p.id} variant="primary" tone="soft" className="gap-1 pr-0.5">
              {p.text}
              <Button
                type="button" size="xs" variant="ghost" shape="round"
                aria-label={`Turn off ${p.text}`} data-pill={p.id} onClick={() => changeFx(p.reset)}
              >
                <X aria-hidden />
              </Button>
            </Badge>
          ))}
          <Button type="button" size="sm" variant="ghost" onClick={turnAllOff}>Turn all off</Button>
        </>
      )}
    </div>
  );
}
