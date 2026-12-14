import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { SegmentedControl, Slider, Switch } from "my-you-eye";
import type { ShareDisplay, ShareLook } from "@/api";
import { MAX_ZOOM } from "@/features/backdrop/placement";
import { AMOUNT, MUSIC_LOOKS, type ImageFit, type MusicLook } from "@/features/backdrop/prefs";

/** A label above its control (the dialog's Display rows, at every width). */
export function Stacked({ label, children, reveal }: { label: string; children: ReactNode; reveal?: boolean }) {
  // `reveal`: a row that appears below the fold on a choice (Hue after Custom) scrolls itself into view.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!reveal) return;
    // After the row has its full height (two frames), so the scroll is measured to its real bottom edge.
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => ref.current?.scrollIntoView({ block: "end", behavior: "smooth" })); });
    return () => cancelAnimationFrame(id);
  }, [reveal]);
  return (
    <div ref={ref} className="flex min-w-0 scroll-mb-3 flex-col gap-1.5">
      <span className="text-sm">{label}</span>
      {children}
    </div>
  );
}

const FIT_OPTIONS = [{ value: "fill", label: "Fill" }, { value: "fit", label: "Whole Image" }] as const satisfies readonly { value: ImageFit; label: string }[];
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** A slider under its label, from the look's value or the page's default. */
function Row({ label, value, min = 0, max = 1, step = 0.05, format = pct, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; format?: (v: number) => string; onChange: (v: number) => void }) {
  return <Stacked label={label}><Slider size="sm" aria-label={label} min={min} max={max} step={step} value={value} formatValue={format} onValueChange={onChange} /></Stacked>;
}

/**
 * The chosen look's own settings (SHR-14), behind a closed "More" line: the names and ranges of Settings › Display
 * (LookRows.tsx), the defaults the guest's page uses (guest/background.ts). A picture: how it covers the screen and
 * which part of it is in the middle, so a face is not cut off.
 */
export function ShareLookRows({ look, s, set }: { look: ShareLook; s: ShareDisplay; set: (patch: ShareDisplay) => void }) {
  const [open, setOpen] = useState(false);
  if (look === "none") return null;
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-0 cursor-pointer items-center gap-2 text-left text-sm">
        <ChevronRight aria-hidden className={`size-4 shrink-0 text-muted transition-transform ${open ? "rotate-90" : ""}`} />
        More
      </button>
      {open && (look === "image" ? <PictureRows s={s} set={set} /> : (MUSIC_LOOKS as readonly string[]).includes(look) && <MusicRows look={look as MusicLook} s={s} set={set} />)}
    </>
  );
}

function PictureRows({ s, set }: { s: ShareDisplay; set: (patch: ShareDisplay) => void }) {
  const fit = s.fit ?? "fill";
  return (
    <>
      <Stacked label="Fit">
        <SegmentedControl<ImageFit> fullWidth size="sm" aria-label="Fit" options={FIT_OPTIONS} value={fit} onValueChange={(v) => set({ fit: v })} />
      </Stacked>
      {fit === "fill" && (
        <>
          <Row label="Zoom" min={1} max={MAX_ZOOM} value={Math.max(1, s.zoom ?? 1)} format={(v) => `${v.toFixed(1)}×`} onChange={(zoom) => set({ zoom })} />
          <Row label="Left to Right" max={100} step={1} value={s.focusX ?? 50} format={(v) => `${Math.round(v)}%`} onChange={(focusX) => set({ focusX })} />
          <Row label="Top to Bottom" max={100} step={1} value={s.focusY ?? 50} format={(v) => `${Math.round(v)}%`} onChange={(focusY) => set({ focusY })} />
        </>
      )}
    </>
  );
}

function MusicRows({ look, s, set }: { look: MusicLook; s: ShareDisplay; set: (patch: ShareDisplay) => void }) {
  const a = AMOUNT[look];
  const amount = s.amount?.[look] ?? a.v;
  const setAmount = (v: number) => set({ amount: { ...s.amount, [look]: v } });
  return (
    <>
      {look === "fireflies" ? (
        <Stacked label={a.name}>
          <SegmentedControl<"3" | "6"> fullWidth size="sm" aria-label={a.name} options={[{ value: "3", label: "3" }, { value: "6", label: "6" }]} value={amount > 4 ? "6" : "3"} onValueChange={(v) => setAmount(Number(v))} />
        </Stacked>
      ) : look !== "fog" && <Row label={a.name} min={a.min} max={a.max} step={a.step} value={amount} format={String} onChange={setAmount} />}
      <Row label="Reaction" value={s.reaction?.[look] ?? 0.7} onChange={(v) => set({ reaction: { ...s.reaction, [look]: v } })} />
      {look === "aurora" && <Row label="Position" value={s.auroraPosition ?? 0.5} onChange={(auroraPosition) => set({ auroraPosition })} />}
      {look === "aurora" && <Row label="Spread" value={s.auroraSpread ?? 0.5} onChange={(auroraSpread) => set({ auroraSpread })} />}
      {look === "bars" && (
        <>
          <Row label="Height" min={0.1} max={0.6} value={s.barsHeight ?? 0.3} onChange={(barsHeight) => set({ barsHeight })} />
          <label className="flex min-w-0 cursor-pointer items-center justify-between gap-3 text-sm">
            Mirrored
            <Switch size="sm" aria-label="Mirrored" checked={s.barsMirrored ?? false} onCheckedChange={(barsMirrored) => set({ barsMirrored })} />
          </label>
        </>
      )}
    </>
  );
}
