import { Button, FormField, Slider } from "my-you-eye";
import { RotateCcw } from "lucide-react";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The value with its unit, as shown right of the slider. */
  text: string;
  /** Called on every move (updates the label). */
  onChange: (v: number) => void;
  /** Called on release (pointer up / key up): this is when the mix is re-rendered. */
  onCommit: () => void;
  /** Adds a reset button that sets this value back. */
  resetTo?: number;
  hint?: string;
}

/** Label | slider + value (+ reset). Dragging updates the value; the sound changes on release. */
export function FxSlider({ label, value, min, max, step, text, onChange, onCommit, resetTo, hint }: Props) {
  return (
    <FormField label={label} layout="inline" hint={hint}>
      <div className="flex min-w-0 items-center gap-2">
        <Slider
          size="sm" aria-label={label} aria-valuetext={text} className="min-w-0 flex-1"
          min={min} max={max} step={step} value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerUp={onCommit} onKeyUp={onCommit}
        />
        <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted">{text}</span>
        {resetTo !== undefined && (
          <Button
            type="button" variant="ghost" size="icon-sm" aria-label={`Reset ${label}`}
            disabled={value === resetTo} onClick={() => { onChange(resetTo); onCommit(); }}
          >
            <RotateCcw aria-hidden />
          </Button>
        )}
      </div>
    </FormField>
  );
}
