import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useEffects } from "@/stores/downloadEffects";
import { usePreview } from "@/stores/previewStore";
import { formatTime } from "../format";
import { useBars } from "./bars";
import { applyRange, commitRangeKnob, getPlayer, seekTo } from "./controller";
import { drawBars } from "./drawBars";
import { HandleTime } from "./HandleTime";
import { currentFx, mixId, sourceParam } from "./mixFx";

const H = 56; // bar area height (px)
const LABEL_GAP = 64; // min px between the two handle times before they are pushed apart

/**
 * The preview's track (layout A): loudness bars, two trim handles with their times under them (click a time to type
 * it), the playhead, click or drag on the bars to seek.
 */
export function WaveBars() {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const { duration, start, end, pointer, currentTime } = usePreview();
  const original = useEffects((s) => s.original);
  const fxState = useEffects();
  const { orig, ref, after, heard, order, v } = useBars();

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!cv.current) return;
    const id = mixId(sourceParam(), currentFx());
    drawBars(cv.current, {
      width, height: H, duration, start, end, orig, ref, heard, order,
      curve: original ? null : (after.get(id) ?? null),
      current: getPlayer().mixId ?? id,
    });
  }, [width, duration, start, end, orig, ref, after, heard, order, v, original, fxState, currentTime]);

  const x = (t: number) => (duration ? (t / duration) * width : 0);
  const tAt = (clientX: number) => {
    const r = wrap.current!.getBoundingClientRect();
    return Math.max(0, Math.min(duration, ((clientX - r.left) / r.width) * duration));
  };
  // Dragging is held by pointer capture: the part that captured the pointer gets the moves (data-drag says which).
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!duration) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.currentTarget.dataset.drag === "seek") seekTo(Math.min(Math.max(tAt(e.clientX), start), end));
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const which = e.currentTarget.dataset.drag;
    const t = Math.round(tAt(e.clientX));
    if (which === "0") applyRange(Math.min(t, end - 1), end);
    else if (which === "1") applyRange(start, Math.max(t, start + 1));
    else if (which === "seek") seekTo(Math.min(Math.max(tAt(e.clientX), start), end));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const which = e.currentTarget.dataset.drag;
    if (which === "0" || which === "1") commitRangeKnob(which === "0" ? 0 : 1);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>, which: 0 | 1) => {
    const d = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    const step = d * (e.shiftKey ? 10 : 1);
    if (which === 0) applyRange(Math.max(0, Math.min(start + step, end - 1)), end);
    else applyRange(start, Math.min(duration, Math.max(end + step, start + 1)));
    commitRangeKnob(which);
  };

  // The two times sit under their handles, pushed apart when the handles are close, kept inside the card.
  let sx = x(start), ex = x(end);
  if (ex - sx < LABEL_GAP) {
    const mid = (sx + ex) / 2;
    sx = mid - LABEL_GAP / 2;
    ex = mid + LABEL_GAP / 2;
  }
  const clampX = (p: number) => Math.max(28, Math.min(width - 28, p));
  const handle = (which: 0 | 1, t: number) => (
    <div
      role="slider"
      tabIndex={0}
      aria-label={which === 0 ? "Start time" : "End time"}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(t)}
      aria-valuetext={formatTime(t)}
      className="group absolute -top-1 grid w-4 -translate-x-1/2 cursor-ew-resize touch-none place-items-center rounded-ui focus-visible:outline-2 focus-visible:outline-ring"
      style={{ left: x(t), height: H + 8 }}
      data-drag={which}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onKeyDown={(e) => key(e, which)}
    >
      <span className="h-full w-1 rounded-full bg-fg/85 group-hover:bg-fg" />
    </div>
  );

  return (
    <div className="relative pb-9" aria-label="Preview track">
      <div ref={wrap} className="relative cursor-pointer touch-none select-none" style={{ height: H }} data-drag="seek" onPointerDown={down} onPointerMove={move} onPointerUp={up}>
        <canvas ref={cv} className="block size-full" aria-hidden />
        {duration > 0 && (
          <div
            role="slider"
            tabIndex={0}
            aria-label="Playback position"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime * 100) / 100}
            aria-valuetext={formatTime(currentTime)}
            className={`absolute -top-1 grid w-3 -translate-x-1/2 cursor-ew-resize touch-none place-items-center rounded-ui focus-visible:outline-2 focus-visible:outline-ring ${pointer ? "" : "opacity-0 focus-visible:opacity-100"}`}
            style={{ left: x(currentTime), height: H + 8 }}
            data-drag="seek"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onKeyDown={(e) => {
              const d = e.key === "ArrowLeft" ? -5 : e.key === "ArrowRight" ? 5 : 0;
              if (!d) return;
              e.preventDefault();
              seekTo(Math.min(Math.max(currentTime + d, start), end));
            }}
          >
            <span className="pointer-events-none h-full w-0.5 rounded-full bg-fg" />
          </div>
        )}
        {duration > 0 && handle(0, start)}
        {duration > 0 && handle(1, end)}
      </div>
      {duration > 0 && (
        <>
          <div className="absolute bottom-0 -translate-x-1/2" style={{ left: clampX(sx) }}>
            <HandleTime label="Start" value={start} onCommit={(s) => applyRange(Math.min(Math.max(0, Math.min(duration, s)), end - 1), end)} />
          </div>
          <div className="absolute bottom-0 -translate-x-1/2" style={{ left: clampX(ex) }}>
            <HandleTime label="End" value={end} onCommit={(s) => applyRange(start, Math.max(Math.max(0, Math.min(duration, s)), start + 1))} />
          </div>
        </>
      )}
    </div>
  );
}
