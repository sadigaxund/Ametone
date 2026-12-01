import { useState } from "react";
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

/** The library's sm thumb is 12px (size-3): its centre runs from 6px to 100% - 6px. */
const THUMB = 12;

/**
 * A slider row of the effects grid (mock V1). No value column: the value floats over the knob while you move,
 * hover or focus it. The knob moves freely while dragging and settles on the step on release (`snap="release"`).
 * The bubble is app-side (the library Slider has no floating readout, sadigaxund/my-you-eye#127) and drawn like the
 * library's Tooltip: same surface, border, radius, text size and shadow.
 */
// Kept on purpose: its own reset slot and value bubble (my-you-eye#112, #127); adopting the library slider changes the layout.
export function FxSlider({ label, value, min, max, step, text, onChange, onCommit, resetTo, hint }: Props) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [live, setLive] = useState<number | null>(null); // the knob's unsnapped position while dragging
  const at = live ?? value;
  const pct = max > min ? Math.min(1, Math.max(0, (at - min) / (max - min))) : 0;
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
      <div
        className="relative"
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onFocus={(e) => setFocus(e.target.matches(":focus-visible"))}
        onBlur={() => setFocus(false)}
        onInput={(e) => setLive(Number((e.target as HTMLInputElement).value))}
        onPointerUp={() => setLive(null)}
        onPointerCancel={() => setLive(null)}
      >
        <Slider
          size="sm" aria-label={label} snap="release"
          min={min} max={max} step={step} value={value}
          formatValue={() => text}
          onValueChange={(v) => { if (v !== value) onChange(v); }}
          onValueCommit={() => { setLive(null); onCommit(); }}
        />
        {(hover || focus || live !== null) && (
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-full z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-ui-sm border border-border bg-bg px-2 py-0.5 text-xs text-fg tabular-nums shadow-lg"
            style={{ left: `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${pct})` }}
          >
            {text}
          </span>
        )}
      </div>
    </FxRow>
  );
}
