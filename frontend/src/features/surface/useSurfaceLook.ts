// Puts the chosen Surfaces look on the page: the attributes and opacities glass.css draws with. Mounted once.
import { useEffect } from "react";
import { usePerformance } from "@/app/performance";
import { useColour } from "@/features/backdrop/accent";
import { useBackdrop } from "@/features/backdrop/prefs";
import { useReadFloor } from "@/features/backdrop/readability";
import { bendPanes } from "./bend";
import { useGround } from "./ground";
import { canBend, drawn, useSurface } from "./prefs";
import { pressButtons } from "./press";
import { darker, opacityFor } from "./shade";

/** The least opacity of each look, over the page's background and over moving content. */
const LEAST = { frosted: [0.55, 0.72], clear: [0.42, 0.7], tint: [0.5, 0.72] } as const;
/** The brightest the animated backgrounds get, and a light cover that scrolls under a bar. */
const LOOKS_BRIGHT = 0.16;
const COVER_BRIGHT = 0.9;

export function useSurfaceLook() {
  const { surface, dark } = useSurface();
  const plain = usePerformance((s) => s.on);
  const look = plain ? "solid" : drawn(surface);
  const picture = useBackdrop((s) => s.look === "image");
  const bright = useReadFloor((s) => s.bright);
  const hue = useColour((s) => (look === "tint" ? s.hue : 0));
  useEffect(() => {
    const root = document.documentElement;
    if (look === "solid") return;
    root.dataset.glass = look;
    if (canBend && look !== "frosted") root.dataset.bending = "";
    const stop = [pressButtons(), ...(canBend && look !== "frosted" ? [bendPanes()] : [])];
    return () => {
      delete root.dataset.glass;
      delete root.dataset.bending;
      stop.forEach((f) => f());
    };
  }, [look]);
  useEffect(() => {
    if (look === "solid") return;
    const s = document.documentElement.style, [page, over] = LEAST[look];
    s.setProperty("--glass-page", darker(Math.max(page, opacityFor(picture ? bright : LOOKS_BRIGHT)), dark).toFixed(3));
    s.setProperty("--glass-over", darker(Math.max(over, opacityFor(COVER_BRIGHT)), dark).toFixed(3));
    s.setProperty("--glass-hue", hue.toFixed(1));
    return () => ["--glass-page", "--glass-over", "--glass-hue"].forEach((v) => s.removeProperty(v));
  }, [look, dark, picture, bright, hue]);
  const ground = useGround();
  useEffect(() => {
    if (!ground) return;
    document.documentElement.style.setProperty("--color-bg", ground);
    return () => void document.documentElement.style.removeProperty("--color-bg");
  }, [ground]);
}
