import { useState } from "react";
import { ImagePlus, Pencil, Trash2 } from "lucide-react";
import { Button } from "my-you-eye";
import type { ShareDisplay, ShareLook } from "@/api";
import { placeImage } from "@/features/backdrop/placement";
import { SKETCH } from "@/features/settings/LookPicker";

/**
 * The Display section's preview (owner, 2026-12-05): what guests get, large. A picture shows with its blur and dim and
 * the small round Change / Remove on its corner (clicking it also changes it); a moving look shows its sketch; rain
 * draws its lines over either. A card in the middle stands for the page's content. Wide, the dialog's full width, on a
 * computer and a phone (SHR-14).
 */
export function SharePreview({ look, s, picture, accent, onPick, onRemove }: {
  look: ShareLook; s: ShareDisplay & Required<Pick<ShareDisplay, "rain" | "blur" | "dim">>; picture: string; accent: string; onPick: () => void; onRemove: () => void;
}) {
  const pic = look === "image";
  const rain = s.rain === "off" ? null : s.rain === "drizzle" ? 34 : 20;
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-ui border border-border bg-bg"
      // The link's accent, in the preview only (the looks are drawn in --color-primary); the dialog keeps the app's own.
      style={{ ...(pic ? {} : SKETCH[look]), ["--color-primary" as string]: accent, borderColor: accent }}>
      {pic && picture && (
        <button type="button" aria-label="Change picture" onClick={onPick} className="absolute inset-0 cursor-pointer">
          <Placed src={picture} s={s} />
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
  );
}

/** The picture where guests get it (Fit, Zoom, Position: backdrop/placement.ts, on a screen of the preview's shape); a
 *  blurred copy fills what it leaves free, as on their page. */
function Placed({ src, s }: { src: string; s: ShareDisplay & { blur: number } }) {
  const [size, setSize] = useState<{ src: string; w: number; h: number } | null>(null);
  const known = size?.src === src ? size : null;
  const W = 16, H = 9;
  const whole = s.fit === "fit";
  const at = known && !whole ? placeImage(W, H, known.w, known.h, s.zoom ?? 1, s.focusX ?? 50, s.focusY ?? 50) : null;
  const free = whole || (at && (at.w < W - 0.01 || at.h < H - 0.01));
  return (
    // Blur's soft edges are pushed outside the frame by drawing everything larger than it (no scale transform: with
    // one, a GPU-drawn page re-rasterised it a pixel or two bigger whenever Dim changed); a fixed layer.
    <span aria-hidden className="absolute will-change-transform" style={{ inset: -s.blur / 2, filter: s.blur ? `blur(${s.blur / 4}px)` : undefined }}>
      {free && <img src={src} alt="" className="absolute inset-0 size-full object-cover blur-lg" />}
      <img
        src={src} alt="" onLoad={(e) => setSize({ src, w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        className={`absolute max-w-none ${at ? "" : `inset-0 size-full ${whole ? "object-contain" : "object-cover"}`}`}
        style={at ? { left: `${(at.x / W) * 100}%`, top: `${(at.y / H) * 100}%`, width: `${(at.w / W) * 100}%`, height: `${(at.h / H) * 100}%` } : undefined}
      />
    </span>
  );
}
