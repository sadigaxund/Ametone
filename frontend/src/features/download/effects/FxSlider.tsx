import { Button, Slider } from "my-you-eye";
import { RotateCcw } from "lucide-react";
import { FxRow } from "./FxRow";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The value with its unit, shown right after the track (follows `value`, which updates in snapped steps). */
  text: string;
  /** Called on every snapped change while dragging (updates the label). */
  onChange: (v: number) => void;
  /** Called on release and per key step: this is when the mix is re-rendered. */
  onCommit: () => void;
  /** Adds a reset button that sets this value back. */
  resetTo?: number;
  hint?: string;
}

/**
 * A slider row of the effects grid. The knob moves freely while dragging and settles on the step on release
 * (`snap="release"`). Value and reset sit in the grid's own columns (the library Slider stacks them above the
 * track; see .dev/port/my-you-eye-notes.md, Slider inline readout).
 */
export function FxSlider({ label, value, min, max, step, text, onChange, onCommit, resetTo, hint }: Props) {
  const reset = resetTo === undefined ? null : (
    <Button
      type="button" variant="ghost" size="icon-sm" aria-label={`Reset ${label}`} disabled={value === resetTo}
      onClick={() => { onChange(resetTo); onCommit(); }}
    >
      <RotateCcw aria-hidden />
    </Button>
  );
  return (
    <FxRow label={label} hint={hint} value={text} reset={reset}>
      <Slider
        size="sm" aria-label={label} snap="release"
        min={min} max={max} step={step} value={value}
        formatValue={() => text}
        onValueChange={(v) => { if (v !== value) onChange(v); }}
        onValueCommit={() => onCommit()}
      />
    </FxRow>
  );
}
