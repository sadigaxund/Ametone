import { Button } from "my-you-eye";
import { EFFECT_DEFAULTS, LOOKS, STYLE_KEYS, useEffects, type EffectsState, type LookValues } from "@/stores/downloadEffects";
import { onEffectChange } from "../preview/controller";

function matches(e: EffectsState, v: LookValues): boolean {
  return !e.original && STYLE_KEYS.every((k) => e[k] === (v[k] ?? EFFECT_DEFAULTS[k]));
}

/** One-click looks; the chip of the look whose values are currently set shows pressed. */
export function LooksRow() {
  const fx = useEffects();
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label="Looks">
      <span className="text-xs font-medium text-muted">Looks</span>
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
  );
}
