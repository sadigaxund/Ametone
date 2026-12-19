// How dark glass must be so that its quietest text reads at 4.5:1 over what is behind it.
const srgb = (l: number) => (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055);

/** The glass's own colour as sRGB grey, and the luminance of its quietest text (--color-muted in glass.css). */
const TINT = 0.09;
const TEXT = 0.52;
const DARKEST = srgb((TEXT + 0.05) / 4.6 - 0.05);

/** The tint's opacity over something as bright as `behind` (luminance, 0-1). */
export function opacityFor(behind: number): number {
  const b = srgb(Math.max(0, Math.min(1, behind)));
  return b <= DARKEST ? 0 : Math.min(0.95, (b - DARKEST) / (b - TINT));
}

/** With Glass Darkness on top: 0 leaves it, 1 is nearly solid. */
export const darker = (opacity: number, dark: number) => opacity + (0.96 - opacity) * dark;
