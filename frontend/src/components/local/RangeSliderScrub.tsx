// Seek affordances for RangeSlider (part of the RangeSlider stand-in; Upstream: sadigaxund/my-you-eye#57):
// a time label that follows the pointer over the track, and a draggable playhead marker.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "my-you-eye";

export type ScrubNote = "outside" | "unrendered" | null;

/** Time label above the track at `frac` (0-1). It slides from left- to right-aligned so it never leaves the track. */
export function ScrubLabel({ frac, text, note, raised }: { frac: number; text: string; note: ScrubNote; raised?: boolean }) {
  const quiet = note === "outside";
  return (
    <div
      aria-hidden
      data-scrub-label
      className={cn(
        "pointer-events-none absolute z-30 whitespace-nowrap rounded-ui-sm px-2 py-1 font-mono text-xs font-semibold shadow-elevated",
        raised ? "bottom-[calc(50%+2.25rem)]" : "bottom-[calc(50%+0.875rem)]",
        quiet ? "border border-border bg-surface-elevated text-fg" : "bg-fg text-bg",
      )}
      style={{ left: `${frac * 100}%`, transform: `translateX(-${frac * 100}%)` }}
    >
      {text}
      {note && <span className="ml-1.5 font-sans font-medium opacity-70">{note === "outside" ? "outside range" : "not rendered"}</span>}
    </div>
  );
}

/** Thin guide line under the hovered position. */
export function ScrubGuide({ frac }: { frac: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute top-1/2 z-[6] h-4 w-px -translate-x-1/2 -translate-y-1/2 bg-[color-mix(in_oklab,var(--color-fg)_55%,transparent)]"
      style={{ left: `${frac * 100}%` }}
    />
  );
}

interface MarkerHandleProps {
  value: number;
  bounds: [number, number];
  pct: (v: number) => string;
  /** Position of a value along the whole track, 0-1. */
  frac: (v: number) => number;
  valueAt: (clientX: number) => number;
  format: (v: number) => string;
  note: (v: number) => ScrubNote;
  onCommit: (v: number) => void;
  disabled?: boolean;
  /** Keyboard step in value units (arrows); PageUp/PageDown use 6x. */
  keyStep?: number;
}

/**
 * The playhead marker as a handle: drag it (a faint mark stays where playback is, the label shows the target),
 * release to commit, Esc cancels. Also a keyboard slider (arrows / Page keys seek at once).
 */
export function MarkerHandle({ value, bounds, pct, frac, valueAt, format, note, onCommit, disabled, keyStep = 5 }: MarkerHandleProps) {
  const [drag, setDrag] = useState<{ v: number; touch: boolean; moved: boolean } | null>(null);
  const cancelled = useRef(false);
  const clamp = (v: number) => Math.min(Math.max(v, bounds[0]), bounds[1]);
  useEffect(() => {
    if (!drag) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      cancelled.current = true;
      setDrag(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drag]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelled.current = false;
    setDrag({ v: clamp(value), touch: e.pointerType === "touch", moved: false }); // a plain click on the handle must not seek
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag) return; // not dragging: let it bubble so the track clears its hover label over the handle
    e.stopPropagation();
    setDrag({ ...drag, v: clamp(valueAt(e.clientX)), moved: true });
  };
  const up = () => {
    if (drag?.moved && !cancelled.current) onCommit(drag.v);
    setDrag(null);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const d: Record<string, number> = { ArrowRight: keyStep, ArrowUp: keyStep, ArrowLeft: -keyStep, ArrowDown: -keyStep, PageUp: keyStep * 6, PageDown: -keyStep * 6 };
    if (disabled || !(e.key in d)) return;
    e.preventDefault();
    onCommit(clamp(value + (d[e.key] ?? 0)));
  };

  const shown = drag ? drag.v : value;
  return (
    <>
      {drag && (
        <div
          aria-hidden
          className="pointer-events-none absolute top-1/2 z-[5] h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color-mix(in_oklab,var(--color-fg)_35%,transparent)]"
          style={{ left: pct(value) }}
        />
      )}
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Playback position"
        aria-valuemin={bounds[0]}
        aria-valuemax={bounds[1]}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={format(shown)}
        data-marker
        data-dragging={drag ? true : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setDrag(null)}
        onKeyDown={key}
        style={{ left: pct(shown) }}
        className={cn(
          "absolute top-1/2 z-[15] -translate-x-1/2 -translate-y-1/2 touch-none rounded-full bg-fg",
          "before:absolute before:-inset-x-2.5 before:-inset-y-2 before:content-['']",
          "focus-ring focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-ring",
          "transition-[width,height] duration-[var(--duration-fast)]",
          drag ? "h-5 w-3 cursor-grabbing ring-4 ring-[color-mix(in_oklab,var(--color-fg)_14%,transparent)]" : "h-4 w-0.5 cursor-grab hover:w-1.5",
        )}
      />
      {drag && <ScrubLabel frac={frac(drag.v)} text={format(drag.v)} note={note(drag.v)} raised={drag.touch} />}
    </>
  );
}
