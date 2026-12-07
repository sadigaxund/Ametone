import { useState } from "react";
import { ImagePlus, Pencil, Trash2 } from "lucide-react";
import { Button, SegmentedControl } from "my-you-eye";
import type { ShareDisplay, ShareLook } from "@/api";
import { SKETCH } from "@/features/settings/LookPicker";

/**
 * The Display section's preview (owner, 2026-12-05): what guests get, large. A picture shows with its blur and dim and
 * the small round Change / Remove on its corner (clicking it also changes it); a moving look shows its sketch; rain
 * draws its lines over either. A card in the middle stands for the page's content. Phone (opened by default) or Computer
 * switches the frame's shape (SHR-14).
 */
export function SharePreview({ look, s, picture, accent, onPick, onRemove }: {
  look: ShareLook; s: Required<Pick<ShareDisplay, "rain" | "blur" | "dim">>; picture: string; accent: string; onPick: () => void; onRemove: () => void;
}) {
  const [device, setDevice] = useState<"phone" | "computer">("phone");
  const pic = look === "image";
  const rain = s.rain === "off" ? null : s.rain === "drizzle" ? 34 : 20;
  return (
    <div className="flex min-w-0 flex-col gap-2">
    <SegmentedControl<"phone" | "computer">
      size="sm" aria-label="Preview Size" fullWidth value={device} onValueChange={setDevice}
      options={[{ value: "phone", label: "Phone" }, { value: "computer", label: "Computer" }]}
    />
    <div className={`relative mx-auto w-full overflow-hidden rounded-ui border border-border bg-bg ${device === "phone" ? "aspect-[9/16] max-w-[45%]" : "aspect-video"}`}
      // The link's accent, in the preview only (the looks are drawn in --color-primary); the dialog keeps the app's own.
      style={{ ...(pic ? {} : SKETCH[look]), ["--color-primary" as string]: accent, borderColor: accent }}>
      {pic && picture && (
        <button type="button" aria-label="Change picture" onClick={onPick} className="absolute inset-0 cursor-pointer">
          {/* Blur's soft edges are pushed outside the frame by drawing the picture larger than it (no scale transform:
              with one, a GPU-drawn page re-rasterised it a pixel or two bigger whenever Dim changed); a fixed layer. */}
          <img src={picture} alt="" className="absolute max-w-none object-cover will-change-transform"
            style={{ inset: -s.blur / 2, width: `calc(100% + ${s.blur}px)`, height: `calc(100% + ${s.blur}px)`, filter: s.blur ? `blur(${s.blur / 4}px)` : undefined }} />
          <span aria-hidden className="absolute inset-0 bg-bg" style={{ opacity: s.dim }} />
        </button>
      )}
      {rain && (
        <span aria-hidden className="pointer-events-none absolute inset-0"
          style={{ background: `repeating-linear-gradient(100deg, transparent 0 ${rain}px, color-mix(in oklab, var(--color-fg) 9%, transparent) ${rain}px ${rain + 1}px)` }} />
      )}
      <span aria-hidden className="pointer-events-none absolute inset-x-[30%] inset-y-[20%] flex flex-col justify-end gap-1.5 rounded-ui-sm border border-fg/10 bg-card/85 p-2">
        <span className="h-1 w-3/5 rounded-full bg-fg/20" />
        <span className="h-1 w-full rounded-full bg-fg/10"><span className="block h-full w-2/5 rounded-full" style={{ background: accent }} /></span>
      </span>
      {pic && !picture && (
        <span className="absolute inset-0 grid place-items-center">
          <Button variant="secondary" size="sm" onClick={onPick}><ImagePlus aria-hidden /> Choose Picture</Button>
        </span>
      )}
      {pic && picture && (
        <span className="absolute bottom-2 right-2 flex gap-1.5">
          <Button variant="secondary" size="icon-sm" shape="round" aria-label="Change picture" onClick={onPick}><Pencil aria-hidden /></Button>
          <Button variant="secondary" size="icon-sm" shape="round" aria-label="Remove picture" onClick={onRemove}><Trash2 aria-hidden /></Button>
        </span>
      )}
    </div>
    </div>
  );
}
