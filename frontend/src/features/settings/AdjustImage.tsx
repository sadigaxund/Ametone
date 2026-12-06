import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button, Slider } from "my-you-eye";
import type { ImageInfo } from "@/features/backdrop/deviceImage";
import { MAX_ZOOM, minZoom, reachableFocus } from "@/features/backdrop/placement";
import { setImagePrefs, useBackdrop } from "@/features/backdrop/prefs";

/**
 * Settings › Display › Adjust (docs/plan.md 15.1): the page steps aside and the background itself is what you move.
 * Drag (mouse or one finger) to move it, the wheel or a pinch or the slider to zoom. Done keeps it; Reset centres it
 * at 1x; Escape (and Cancel) puts back what was there before.
 */
export function AdjustImage({ info, onClose }: { info: ImageInfo; onClose: () => void }) {
  const p = useBackdrop((s) => s.image);
  const [before] = useState(() => ({ zoom: p.zoom, focusX: p.focusX, focusY: p.focusY }));
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const iw = info.width ?? 1, ih = info.height ?? 1;

  // Everything but the background hides while adjusting (styles/app.css, html[data-adjusting]).
  useEffect(() => {
    document.documentElement.dataset.adjusting = "";
    return () => { delete document.documentElement.dataset.adjusting; };
  }, []);

  const set = (zoom: number, fx: number, fy: number) => {
    const z = Math.min(MAX_ZOOM, Math.max(minZoom(innerWidth, innerHeight, iw, ih), zoom));
    const [x, y] = reachableFocus(innerWidth, innerHeight, iw, ih, z, fx, fy);
    setImagePrefs({ zoom: z, focusX: x, focusY: y });
  };
  const cancel = () => { setImagePrefs(before); onClose(); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") cancel(); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  const size = (zoom: number) => Math.max(innerWidth / iw, innerHeight / ih) * zoom; // screen pixels per image pixel
  const onMove = (e: React.PointerEvent) => {
    const old = pointers.current.get(e.pointerId);
    if (!old) return;
    const pts = [...pointers.current.values()];
    const cur = useBackdrop.getState().image;
    if (pts.length === 1) {
      const s = size(cur.zoom);
      set(cur.zoom, cur.focusX - ((e.clientX - old.x) / (iw * s)) * 100, cur.focusY - ((e.clientY - old.y) / (ih * s)) * 100);
    } else if (pts.length === 2) {
      const other = pts.find((q) => q !== old)!;
      const was = Math.hypot(old.x - other.x, old.y - other.y), now = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (was > 0) set(cur.zoom * (now / was), cur.focusX, cur.focusY);
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const end = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); };

  return createPortal(
    <div
      className="adjust-image fixed inset-0 z-[var(--z-overlay)] cursor-grab touch-none select-none active:cursor-grabbing"
      role="dialog" aria-modal="true" aria-label="Adjust image"
      onPointerDown={(e) => { if (e.target !== e.currentTarget) return; e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
      onPointerMove={onMove} onPointerUp={end} onPointerCancel={end}
      onWheel={(e) => { const cur = useBackdrop.getState().image; set(cur.zoom * Math.exp(-e.deltaY * 0.0015), cur.focusX, cur.focusY); }}
    >
      <div className="absolute inset-x-0 top-[calc(var(--spacing-safe-top)+1rem)] flex justify-center px-4">
        <p className="m-0 rounded-ui bg-surface-elevated/90 px-3 py-1.5 text-sm text-muted">Drag to move · pinch or scroll to zoom</p>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)]">
        {/* On a phone the slider takes its own row above the buttons, so it is long enough to use with a thumb. */}
        <div className="flex w-full max-w-md cursor-auto flex-wrap items-center justify-end gap-3 rounded-ui bg-surface-elevated/95 p-3 shadow-lg">
          <Slider size="sm" className="min-w-0 basis-full sm:basis-0 sm:flex-1" aria-label="Zoom" min={Math.floor(minZoom(innerWidth, innerHeight, iw, ih) * 100) / 100} max={MAX_ZOOM} step={0.01} value={p.zoom} formatValue={(v) => `${v.toFixed(1)}×`} onValueChange={(z) => set(z, p.focusX, p.focusY)} />
          <Button variant="ghost" size="sm" onClick={() => set(1, 50, 50)}>Reset</Button>
          <Button variant="secondary" size="sm" onClick={cancel}>Cancel</Button>
          <Button variant="primary" size="sm" onClick={onClose}>Done</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
