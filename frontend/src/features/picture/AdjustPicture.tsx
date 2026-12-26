// Adjust (LIB-77): which part of a picture its square shows; drag, wheel, pinch, arrow keys or the slider.
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Slider } from "my-you-eye";
import type { Fit, Whole } from "@/api";
import { toastFail } from "@/app/toastFail";
import { MAX_ZOOM, placeImage } from "@/features/backdrop/placement";
import { cutSquare, dataUrl, loadPicture, reach, START } from "./cut";
import { noteWhole, wholeOf, type Shown } from "./whole";

interface Open { whole: Whole; w: number; h: number; round: boolean; done: (fit: Fit | null) => void }
const useOpen = create<{ at: Open | null }>(() => ({ at: null }));

/** Opens Adjust; the new square to save (at most `max` px), or null after Cancel. */
export async function adjustPicture(shown: Shown, max: number, round = false): Promise<{ dataUrl: string; base64: string } | null> {
  try {
    const whole = await wholeOf(shown);
    const im = await loadPicture(dataUrl(whole.full));
    const fit = await new Promise<Fit | null>((done) => {
      useOpen.getState().at?.done(null);
      useOpen.setState({ at: { whole, w: im.naturalWidth, h: im.naturalHeight, round, done } });
    });
    if (!fit) return null;
    const base64 = await cutSquare(whole.full, fit, max);
    noteWhole(base64, { full: whole.full, fit });
    return { dataUrl: dataUrl(base64), base64 };
  } catch (e) {
    toastFail("Could not open that image", "Adjust failed", e);
    return null;
  }
}

export function AdjustHost() {
  const at = useOpen((s) => s.at);
  return at ? <Body key={at.whole.full.length + JSON.stringify(at.whole.fit)} at={at} /> : null;
}

const STEP = 2; // % of the picture per arrow key

function Body({ at }: { at: Open }) {
  const { w, h } = at;
  const [fit, setFit] = useState(() => reach(w, h, at.whole.fit));
  const [side, setSide] = useState(0);
  const [el, setEl] = useState<HTMLDivElement | null>(null); // there once the dialog has drawn itself
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const finish = (f: Fit | null) => { useOpen.setState({ at: null }); at.done(f); };
  const change = (next: (f: Fit) => Fit) => setFit((f) => reach(w, h, next(f)));
  const scale = (f: Fit) => Math.max(side / w, side / h) * f.zoom; // screen pixels per picture pixel

  useEffect(() => {
    if (!el) return;
    const size = new ResizeObserver(() => setSide(el.clientWidth));
    size.observe(el);
    // React's wheel listener cannot keep the dialog from scrolling.
    const wheel = (e: WheelEvent) => { e.preventDefault(); setFit((f) => reach(w, h, { ...f, zoom: f.zoom * Math.exp(-e.deltaY * 0.0015) })); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { size.disconnect(); el.removeEventListener("wheel", wheel); };
  }, [el, w, h]);

  const move = (e: React.PointerEvent) => {
    const old = pointers.current.get(e.pointerId);
    if (!old || !side) return;
    const now = { x: e.clientX, y: e.clientY }, other = [...pointers.current.entries()].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, now);
    if (!other) change((f) => ({ ...f, x: f.x - ((now.x - old.x) / (w * scale(f))) * 100, y: f.y - ((now.y - old.y) / (h * scale(f))) * 100 }));
    else {
      const was = Math.hypot(old.x - other.x, old.y - other.y);
      if (was > 0) change((f) => ({ ...f, zoom: f.zoom * (Math.hypot(now.x - other.x, now.y - other.y) / was) }));
    }
  };
  const lift = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); };
  const key = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
    if (!by) return;
    e.preventDefault();
    change((f) => ({ ...f, x: f.x + by[0]!, y: f.y + by[1]! }));
  };
  const p = placeImage(side, side, w, h, fit.zoom, fit.x, fit.y);
  return (
    <Dialog open onOpenChange={(o) => !o && finish(null)}>
      <DialogContent size="sm" onOpenAutoFocus={(e) => { if (matchMedia("(hover: none)").matches) e.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>Adjust Image</DialogTitle>
          <DialogDescription>Drag to move, pinch or scroll to zoom.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col items-center gap-4">
          <div
            ref={setEl} data-adjust-stage data-swipe-ignore tabIndex={0} role="group" aria-label="Image, arrow keys move it" onKeyDown={key}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
            onPointerMove={move} onPointerUp={lift} onPointerCancel={lift}
            className={`relative aspect-square w-full max-w-72 cursor-grab touch-none select-none overflow-hidden bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:cursor-grabbing ${at.round ? "rounded-full" : "rounded-ui"}`}
          >
            {side > 0 && <img src={dataUrl(at.whole.full)} alt="" draggable={false} className="pointer-events-none absolute left-0 top-0 max-w-none" style={{ width: p.w, height: p.h, transform: `translate(${p.x}px, ${p.y}px)` }} />}
          </div>
          <Slider size="sm" className="w-full max-w-72" aria-label="Zoom" min={1} max={MAX_ZOOM} step={0.01} value={fit.zoom} formatValue={(v) => `${v.toFixed(1)}×`} onValueChange={(zoom) => change((f) => ({ ...f, zoom }))} />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" className="mr-auto" onClick={() => setFit(reach(w, h, START))}>Reset</Button>
          <Button variant="ghost" onClick={() => finish(null)}>Cancel</Button>
          <Button variant="primary" onClick={() => finish(fit)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
