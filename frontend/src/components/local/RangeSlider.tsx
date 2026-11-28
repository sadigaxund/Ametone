// Local stand-in until my-you-eye's RangeSlider has played/rendered extents, onValueCommit and seek scrubbing.
// Upstream: sadigaxund/my-you-eye#92 (#57 shipped without them)
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "my-you-eye";
import { MarkerHandle, ScrubGuide, ScrubLabel, type ScrubNote } from "./RangeSliderScrub";

export type RangeOverlayTone = "muted" | "warning" | "danger" | "primary";

export interface RangeOverlay {
  from: number;
  to: number;
  tone: RangeOverlayTone;
}

export interface RangeSliderProps {
  min: number;
  max: number;
  step?: number;
  value: [number, number];
  onValueChange: (value: [number, number]) => void;
  /** Minimum distance kept between the two thumbs. */
  minGap?: number;
  disabled?: boolean;
  /** Shaded spans drawn behind the thumbs (e.g. silent regions). */
  overlays?: RangeOverlay[];
  /** Position marker (e.g. playhead). `null` hides it. */
  marker?: number | null;
  /**
   * Render-progress mode (passing either prop enables it): the track is grey, `rendered` (seconds, `null` = none)
   * is tinted and `played` (seconds, `null` = none) is solid; the span outside the thumbs is dimmed.
   */
  played?: number | null;
  rendered?: number | null;
  /** A thumb was released (pointer up), or its keyboard changes settled for 300 ms. */
  onValueCommit?: (value: [number, number], thumb: 0 | 1) => void;
  /** Called with the value under the pointer when the track (not a thumb) is clicked. */
  onSeek?: (value: number) => void;
  /** Text for `aria-valuetext`. */
  formatValue?: (value: number) => string;
  thumbLabels?: [string, string];
  /**
   * Seek affordances (needs `onSeek`): a time label follows the mouse over the track, the `marker` becomes a
   * draggable handle, and track clicks outside the thumbs are ignored (labelled "outside range").
   */
  scrub?: boolean;
  className?: string;
  id?: string;
  "aria-describedby"?: string;
}

const OVERLAY: Record<RangeOverlayTone, string> = {
  muted: "bg-[color-mix(in_oklab,var(--color-muted)_45%,transparent)]",
  warning: "bg-[color-mix(in_oklab,var(--color-warning)_45%,transparent)]",
  danger: "bg-[color-mix(in_oklab,var(--color-danger)_45%,transparent)]",
  primary: "bg-[color-mix(in_oklab,var(--color-primary)_40%,transparent)]",
};

const COMMIT_KEY_MS = 300;
const BAR = "pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full";
const TINT = "bg-[color-mix(in_oklab,var(--color-primary)_35%,transparent)]";
const DIM = "bg-[color-mix(in_oklab,var(--color-bg)_55%,transparent)]";

export function RangeSlider({
  min, max, step = 1, value, onValueChange, minGap = 0, disabled, overlays, marker, onSeek, played, rendered, onValueCommit,
  formatValue = String, thumbLabels = ["Start", "End"], scrub, className, id, ...aria
}: RangeSliderProps) {
  const track = useRef<HTMLDivElement>(null);
  const [lastThumb, setLastThumb] = useState<0 | 1>(0);
  const [dragging, setDragging] = useState<0 | 1 | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const span = Math.max(max - min, Number.EPSILON);
  const frac = (v: number) => (Math.min(Math.max(v, min), max) - min) / span;
  const pct = (v: number) => `${frac(v) * 100}%`;
  const [a, b] = value;
  const latest = useRef({ value, onValueCommit });
  useEffect(() => {
    latest.current = { value, onValueCommit };
  });
  const keyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(keyTimer.current), []);
  const commit = (i: 0 | 1) => latest.current.onValueCommit?.(latest.current.value, i);
  const progress = played !== undefined || rendered !== undefined;

  const snap = (v: number) => {
    const s = Math.round((v - min) / step) * step + min;
    return Math.min(Math.max(Number(s.toFixed(6)), min), max);
  };
  /** Set one thumb, never letting start pass end (and vice versa). */
  const setThumb = (i: 0 | 1, raw: number) => {
    const next: [number, number] = i === 0 ? [Math.min(snap(raw), b - minGap), b] : [a, Math.max(snap(raw), a + minGap)];
    if (i === 0) next[0] = Math.max(next[0], min);
    else next[1] = Math.min(next[1], max);
    if (next[0] !== a || next[1] !== b) onValueChange(next);
  };

  const valueAt = (clientX: number) => {
    const r = track.current?.getBoundingClientRect();
    if (!r || r.width === 0) return min;
    return min + Math.min(Math.max((clientX - r.left) / r.width, 0), 1) * span;
  };

  const onThumbKey = (i: 0 | 1) => (e: KeyboardEvent) => {
    if (disabled) return;
    const cur = i === 0 ? a : b;
    const big = Math.max(step, Math.round(span / 10 / step) * step);
    const targets: Record<string, number> = {
      ArrowRight: cur + step, ArrowUp: cur + step, ArrowLeft: cur - step, ArrowDown: cur - step,
      PageUp: cur + big, PageDown: cur - big, Home: min, End: max,
    };
    if (!(e.key in targets)) return;
    e.preventDefault();
    setLastThumb(i);
    setThumb(i, targets[e.key] ?? cur);
    clearTimeout(keyTimer.current);
    keyTimer.current = setTimeout(() => commit(i), COMMIT_KEY_MS);
  };

  const onThumbDown = (i: 0 | 1) => (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    setDragging(i);
    setLastThumb(i);
  };
  const onThumbMove = (i: 0 | 1) => (e: PointerEvent<HTMLDivElement>) => {
    if (dragging === i) setThumb(i, valueAt(e.clientX));
  };
  const endDrag = (i: 0 | 1) => () => {
    if (dragging === i) commit(i);
    setDragging(null);
  };

  const onTrackDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0 || e.target !== e.currentTarget) return;
    const v = valueAt(e.clientX);
    if (onSeek && scrub && (v < a || v > b)) return; // outside the range: the playhead cannot go there
    if (onSeek) onSeek(v);
    else setThumb(Math.abs(v - a) <= Math.abs(v - b) ? 0 : 1, v);
  };

  const seeking = !!(scrub && onSeek);
  const note = (v: number): ScrubNote => (v < a || v > b ? "outside" : progress && rendered != null && v > rendered ? "unrendered" : null);
  const onTrackHover = (e: PointerEvent<HTMLDivElement>) => {
    if (!seeking || e.pointerType === "touch") return;
    setHover(e.target === e.currentTarget && dragging === null && e.buttons === 0 ? valueAt(e.clientX) : null);
  };

  const thumb = (i: 0 | 1) => {
    const v = i === 0 ? a : b;
    return (
      <div
        key={i}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={thumbLabels[i]}
        aria-orientation="horizontal"
        aria-disabled={disabled || undefined}
        aria-valuemin={i === 0 ? min : Math.min(a + minGap, max)}
        aria-valuemax={i === 0 ? Math.max(b - minGap, min) : max}
        aria-valuenow={v}
        aria-valuetext={formatValue(v)}
        aria-describedby={aria["aria-describedby"]}
        data-dragging={dragging === i || undefined}
        onKeyDown={onThumbKey(i)}
        onPointerDown={onThumbDown(i)}
        onPointerMove={onThumbMove(i)}
        onPointerUp={endDrag(i)}
        onPointerCancel={endDrag(i)}
        style={{ left: pct(v) } as CSSProperties}
        className={cn(
          "absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-2 border-primary bg-fg",
          "before:absolute before:-inset-3 before:content-['']",
          "focus-ring focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-ring",
          lastThumb === i ? "z-20" : "z-10",
          disabled ? "cursor-not-allowed" : "cursor-grab data-[dragging]:cursor-grabbing",
        )}
      />
    );
  };

  return (
    <div
      id={id}
      className={cn("relative h-8 w-full select-none px-2", disabled && "opacity-50", className)}
    >
      {/* Inner box is inset by half a thumb so thumbs at the ends stay inside the control. */}
      <div ref={track} onPointerDown={onTrackDown} onPointerMove={onTrackHover} onPointerLeave={() => setHover(null)} className="relative h-full touch-none">
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-secondary" />
        {progress ? (
          <>
            {rendered != null && rendered > min && (
              <div data-rendered className={cn(BAR, "left-0", TINT)} style={{ width: pct(rendered) }} />
            )}
            {played != null && played > min && <div data-played className={cn(BAR, "left-0 bg-primary")} style={{ width: pct(played) }} />}
            <div className={cn(BAR, "left-0", DIM)} style={{ width: pct(a) }} />
            <div className={cn(BAR, "right-0", DIM)} style={{ width: `calc(100% - ${pct(b)})` }} />
          </>
        ) : (
          <div className={cn(BAR, "bg-primary")} style={{ left: pct(a), width: `calc(${pct(b)} - ${pct(a)})` }} />
        )}
        {overlays?.map((o, i) => (
          <div
            key={i}
            aria-hidden
            data-tone={o.tone}
            className={cn("pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2", OVERLAY[o.tone])}
            style={{ left: pct(Math.min(o.from, o.to)), width: `calc(${pct(Math.max(o.from, o.to))} - ${pct(Math.min(o.from, o.to))})` }}
          />
        ))}
        {seeking && marker != null && (
          <MarkerHandle
            value={marker} bounds={[a, b]} pct={pct} frac={frac} valueAt={valueAt} format={formatValue} note={note}
            onCommit={(v) => onSeek?.(v)} disabled={disabled}
          />
        )}
        {seeking && hover != null && (
          <>
            <ScrubGuide frac={frac(hover)} />
            <ScrubLabel frac={frac(hover)} text={formatValue(hover)} note={note(hover)} />
          </>
        )}
        {!seeking && marker != null && (
          <div
            aria-hidden
            data-marker
            className="pointer-events-none absolute top-1 bottom-1 z-[5] w-0.5 -translate-x-1/2 rounded-full bg-fg"
            style={{ left: pct(marker) }}
          />
        )}
        {thumb(0)}
        {thumb(1)}
      </div>
    </div>
  );
}
