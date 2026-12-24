// The page's ground with Tinted: the theme's dark with a little of the hue of Display › Colour.
import { usePerformance } from "@/app/performance";
import { useColour } from "@/features/backdrop/accent";
import { useBackdrop } from "@/features/backdrop/prefs";
import { drawn, useSurface } from "./prefs";

/** The ground's colour, or null for the theme's own (another surface, your own picture, Performance Mode). */
export function useGround(): string | null {
  const plain = usePerformance((s) => s.on);
  const tinted = useSurface((s) => drawn(s.surface) === "tint") && !plain;
  const picture = useBackdrop((s) => s.look === "image");
  const on = tinted && !picture;
  const hue = useColour((s) => (on ? s.hue : 0));
  return on ? `oklch(0.177 0.02 ${hue.toFixed(1)})` : null; // as dark as --bg-plain (theme.css)
}
