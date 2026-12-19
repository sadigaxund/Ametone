import { Button, Slider, Tooltip } from "my-you-eye";
import { RotateCcw } from "lucide-react";
import { FxRow } from "./FxRow";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The value with its unit, shown in the bubble over the knob while it is moved, hovered or focused. */
  text: string;
  /** Called on every snapped change while dragging. */
  onChange: (v: number) => void;
  /** Called on release and per key step: this is when the mix is re-rendered. */
  onCommit: () => void;
  /** What reset goes back to (a profile's value, the quick pick, or the default). The button is always there,
   * disabled while the value already equals it. */
  resetTo: number;
  hint?: string;
}

/** A slider row of the effects card: the value floats over the knob while it is moved, hovered or focused, and the knob
 *  settles on its step on release. The reset sits in the row's slot. */
export function FxSlider({ label, value, min, max, step, text, onChange, onCommit, resetTo, hint }: Props) {
  const reset = (
    <Tooltip content={`Reset ${label}`}>
      <Button
        type="button" variant="ghost" size="icon-sm" aria-label={`Reset ${label}`} disabled={value === resetTo}
        onClick={() => { onChange(resetTo); onCommit(); }}
      >
        <RotateCcw aria-hidden />
      </Button>
    </Tooltip>
  );
  return (
    <FxRow label={label} hint={hint} slot={reset}>
      <Slider
        size="sm" aria-label={label} snap="release" readout="bubble" bubblePadding="compact" bubbleFade={false}
        min={min} max={max} step={step} value={value}
        formatValue={() => text}
        onValueChange={(v) => { if (v !== value) onChange(v); }}
        onValueCommit={onCommit}
      />
    </FxRow>
  );
}
