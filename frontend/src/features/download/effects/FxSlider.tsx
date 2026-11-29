import { Button, FormField, Slider } from "my-you-eye";
import { RotateCcw } from "lucide-react";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The value with its unit, as shown right of the slider (follows `value`, which updates in snapped steps). */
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
 * Label | slider | value | reset, on one row. The knob moves freely while dragging and settles on the step on
 * release (`snap="release"`). The value and reset sit beside the track here because the library Slider stacks
 * them above it (see .dev/port/my-you-eye-notes.md, Slider inline readout).
 */
export function FxSlider({ label, value, min, max, step, text, onChange, onCommit, resetTo, hint }: Props) {
  return (
    <FormField label={label} layout="inline" hint={hint}>
      <div className="flex min-w-0 items-center gap-2">
        <Slider
          size="sm" aria-label={label} snap="release" className="min-w-0 flex-1"
          min={min} max={max} step={step} value={value}
          formatValue={() => text}
          onValueChange={(v) => { if (v !== value) onChange(v); }}
          onValueCommit={() => onCommit()}
        />
        <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted">{text}</span>
        {/* Every slider keeps the reset button's space, so all tracks in a tab line up. */}
        <Button
          type="button" variant="ghost" size="icon-sm" aria-label={`Reset ${label}`}
          className={resetTo === undefined ? "invisible" : undefined} aria-hidden={resetTo === undefined || undefined}
          tabIndex={resetTo === undefined ? -1 : undefined}
          disabled={resetTo === undefined || value === resetTo}
          onClick={() => { if (resetTo === undefined) return; onChange(resetTo); onCommit(); }}
        >
          <RotateCcw aria-hidden />
        </Button>
      </div>
    </FormField>
  );
}
