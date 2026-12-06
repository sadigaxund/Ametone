// The logo (a raindrop with three bars) in the chosen Colour (docs/plan.md 15.8): its gradient turns with the hue, both
// stops keeping their lightness and strength and their 44.4° step; at Rain Blue it is the original drawing
// (#38bdf8 -> #6366f1). Also keeps the browser tab icon and the desktop window icon in the same colour.
import { useEffect, useId } from "react";
import { RAIN_BLUE_HUE, useColour } from "@/features/backdrop/accent";
import { desktop } from "./desktop";

const DROP = "M32 7 C23.5 20 13.5 29.5 13.5 39.5 A18.5 18.5 0 0 0 50.5 39.5 C50.5 29.5 40.5 20 32 7 Z";
const BARS = [[21.25, 14], [29.25, 24], [37.25, 14]] as const;

/** The two gradient stops for a hue. */
export function logoStops(hue: number): [string, string] {
  if (Math.abs(hue - RAIN_BLUE_HUE) < 0.5) return ["#38bdf8", "#6366f1"];
  const h = hue - 0.34; // Rain Blue's accent is hue 233; the logo's first stop sits at 232.66
  return [`oklch(0.754 0.139 ${h.toFixed(1)})`, `oklch(0.585 0.204 ${((h + 44.4) % 360).toFixed(1)})`];
}

/** The mark as SVG text (for icons). `tile`: on the dark rounded tile of the favicon. */
export function logoSvg(hue: number, tile = false): string {
  const [a, b] = logoStops(hue);
  const bars = BARS.map(([x, hgt]) => `<rect x="${x}" y="${40 - hgt / 2}" width="5.5" height="${hgt}" rx="2.75"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="${tile ? "0 0 64 64" : "6 6.5 52 52"}"><defs><linearGradient id="g" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>${tile ? '<rect width="64" height="64" rx="15" fill="#121821"/>' : ""}<path d="${DROP}" fill="url(#g)"/><g fill="#fff">${bars}</g></svg>`;
}

/** The mark at `className`'s size. `children` replace the three still bars (Now Playing draws its own). */
export function Logo({ className, children }: { className?: string; children?: React.ReactNode }) {
  const hue = useColour((s) => s.hue);
  const id = useId();
  const [a, b] = logoStops(hue);
  return (
    <svg viewBox="6 6.5 52 52" aria-hidden className={className}>
      <defs>
        <linearGradient id={id} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <path d={DROP} fill={`url(#${id})`} />
      {children ?? (
        <g fill="#fff">
          {BARS.map(([x, h]) => <rect key={x} x={x} y={40 - h / 2} width="5.5" height={h} rx="2.75" />)}
        </g>
      )}
    </svg>
  );
}

/** Rasterises the tile icon to a PNG data URL. */
function png(svg: string, size: number): Promise<string | null> {
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const x = c.getContext("2d");
      if (!x) return ok(null);
      x.drawImage(img, 0, 0, size, size);
      ok(c.toDataURL("image/png"));
    };
    img.onerror = () => ok(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/** Keeps the tab icon and the desktop window icon in the chosen Colour (mounted once). */
export function useLogoIcons() {
  const hue = useColour((s) => s.hue);
  useEffect(() => {
    const rain = Math.abs(hue - RAIN_BLUE_HUE) < 0.5;
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')];
    for (const l of links) l.dataset.original ??= l.href;
    let live = true;
    if (rain) {
      for (const l of links) l.href = l.dataset.original!;
      void desktop?.setIcon?.(null);
      return;
    }
    const svg = logoSvg(hue, true);
    void png(svg, 192).then((p) => {
      if (!live) return;
      for (const l of links) l.href = l.type === "image/svg+xml" ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : p ?? l.dataset.original!;
      if (p) void desktop?.setIcon?.(p);
    });
    return () => {
      live = false;
    };
  }, [hue]);
}
