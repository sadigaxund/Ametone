import { useRef, useState } from "react";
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

const snap = (v: number, min: number, max: number, step: number) =>
  Math.min(max, Math.max(min, Number((Math.round((v - min) / step) * step + min).toFixed(6))));

/**
 * Label | slider + value (+ reset). While dragging, the knob follows the pointer freely (a fine step) and the
 * value/label update in snapped steps; on release the knob snaps and the sound changes. Keys move by `step`.
 */
export function FxSlider({ label, value, min, max, step, text, onChange, onCommit, resetTo, hint }: Props) {
  const [drag, setDrag] = useState<number | null>(null);
  // An exact fraction of `step` (>= ~500 positions), so every real step value is on the input's grid.
  const fine = step / Math.max(1, Math.ceil((500 * step) / (max - min)));
  const release = useRef<AbortController | null>(null);
  const end = () => {
    if (!release.current) return;
    release.current.abort();
    release.current = null;
    setDrag(null);
    onCommit();
  };
  const start = () => {
    release.current?.abort();
    release.current = new AbortController();
    setDrag(value);
    // A release outside the input does not always reach it: any release, anywhere, ends the drag.
    const opts = { signal: release.current.signal };
    window.addEventListener("pointerup", end, opts);
    window.addEventListener("pointercancel", end, opts);
  };
  return (
    <FormField label={label} layout="inline" hint={hint}>
      <div className="flex min-w-0 items-center gap-2">
        <Slider
          size="sm" aria-label={label} aria-valuetext={text} className="min-w-0 flex-1"
          min={min} max={max} step={fine} value={drag ?? value}
          onPointerDown={start}
          onChange={(e) => {
            const raw = Number(e.target.value);
            if (drag !== null) setDrag(raw);
            const v = snap(raw, min, max, step);
            if (v !== value) onChange(v);
          }}
          onKeyDown={(e) => {
            // The input runs with a fine step (smooth drag); keys move by the real step instead.
            const big = Math.max(step, (max - min) / 10);
            const by: Record<string, number> = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big };
            const next = e.key === "Home" ? min : e.key === "End" ? max : by[e.key] !== undefined ? snap(value + by[e.key]!, min, max, step) : null;
            if (next === null) return;
            e.preventDefault();
            if (next !== value) onChange(next);
          }}
          onKeyUp={(e) => { if (drag === null && /^(Arrow|Page|Home|End)/.test(e.key)) onCommit(); }}
        />
        <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted">{text}</span>
        {/* Every slider keeps the reset button's space, so all tracks in a tab line up. */}
        <Button
          type="button" variant="ghost" size="icon-sm" aria-label={`Reset ${label}`}
          className={resetTo === undefined ? "invisible" : undefined} aria-hidden={resetTo === undefined || undefined}
          tabIndex={resetTo === undefined ? -1 : undefined}
          disabled={resetTo === undefined || value === resetTo} onClick={() => { if (resetTo === undefined) return; onChange(resetTo); onCommit(); }}
        >
          <RotateCcw aria-hidden />
        </Button>
      </div>
    </FormField>
  );
}
