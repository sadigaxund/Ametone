import { Button, ScrollArea } from "my-you-eye";
import { EFFECT_DEFAULTS, LOOKS, STYLE_KEYS, useEffects, type EffectsState, type LookValues } from "@/stores/downloadEffects";
import { onEffectChange } from "../preview/controller";

function matches(e: EffectsState, v: LookValues): boolean {
  return !e.original && STYLE_KEYS.every((k) => e[k] === (v[k] ?? EFFECT_DEFAULTS[k]));
}

/** One-click presets on one line (scrolls sideways); the chip whose values are currently set shows pressed. */
export function LooksRow() {
  const fx = useEffects();
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-xs font-medium text-muted">Presets</span>
      <ScrollArea orientation="horizontal" fade className="min-w-0 flex-1">
        <div className="flex w-max items-center gap-2 pb-1" role="group" aria-label="Presets">
      {LOOKS.map((l) => (
        <Button
          key={l.name} type="button" size="sm" variant="secondary" pressedVariant="primary"
          pressed={matches(fx, l.values)}
          onClick={() => { fx.applyLook(l.values); onEffectChange(); }}
        >
          {l.name}
        </Button>
      ))}
        </div>
      </ScrollArea>
    </div>
  );
}
