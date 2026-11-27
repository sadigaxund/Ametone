// Local stand-in until my-you-eye ships AmbientBackdrop.
// Upstream: sadigaxund/my-you-eye#62
import { useState } from "react";
import { cn } from "my-you-eye";

export interface AmbientBackdropProps {
  /** Image url. Renders nothing when empty. */
  url?: string | null;
  className?: string;
}

interface Layer {
  id: number;
  url: string;
}

/**
 * Blurred, dimmed copy of an image that fills its positioned parent. Place it as the first
 * child of a `relative` container and lift content with `relative`. Do not put it inside an
 * element with `transform`/`will-change` (the blur re-rasterises every frame there).
 * Blur, dim, saturation and overlay come from the `--ambient-*` tokens.
 */
export function AmbientBackdrop({ url, className }: AmbientBackdropProps) {
  const [layers, setLayers] = useState<Layer[]>(url ? [{ id: 0, url }] : []);
  const [prev, setPrev] = useState(url);
  if (url !== prev) {
    setPrev(url);
    setLayers((l) => (url ? [...l.slice(-1), { id: (l.at(-1)?.id ?? 0) + 1, url }] : []));
  }
  if (!url || layers.length === 0) return null;
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {layers.map((layer, i) => (
        <div
          key={layer.id}
          // Each new layer fades in over the previous one; older layers drop once it is opaque.
          className={cn("absolute -inset-7 bg-cover bg-center", i > 0 && "local-ambient-in")}
          style={{
            backgroundImage: `url("${layer.url.replace(/["\\\n]/g, "")}")`,
            filter: "blur(var(--ambient-blur)) brightness(var(--ambient-dim)) saturate(var(--ambient-saturate))",
          }}
          onAnimationEnd={() => setLayers((l) => l.slice(-1))}
        />
      ))}
      <div
        className="absolute inset-0"
        style={{ background: "color-mix(in oklab, var(--color-bg) calc(var(--ambient-overlay) * 100%), transparent)" }}
      />
    </div>
  );
}
