// Puts the chosen Surfaces look on the page: the attributes and opacities glass.css draws with. Mounted once.
import { useEffect, useState } from "react";
import { coverColours } from "@/features/backdrop/colours";
import { hueOf, useColour } from "@/features/backdrop/accent";
import { useBackdrop } from "@/features/backdrop/prefs";
import { useReadFloor } from "@/features/backdrop/readability";
import { usePlayer } from "@/stores/playerStore";
import { bendPanes } from "./bend";
import { canBend, drawn, useSurface } from "./prefs";
import { pressButtons } from "./press";
import { darker, opacityFor } from "./shade";

/** The least opacity of each look, over the page's background and over moving content. */
const LEAST = { frosted: [0.55, 0.72], clear: [0.42, 0.7], tint: [0.5, 0.72] } as const;
/** The brightest the animated backgrounds get, and a light cover that scrolls under a bar. */
const LOOKS_BRIGHT = 0.16;
const COVER_BRIGHT = 0.9;

/** The playing cover's hue, or the accent's while nothing plays or the cover is grey. */
function useCoverHue(on: boolean): number {
  const track = usePlayer((s) => s.track);
  const accent = useColour((s) => s.hue);
  const key = on && track && !track.file && !track.share ? `${track.id}@${track.updated_at}` : "";
  const [cover, setCover] = useState<{ key: string; hue: number } | null>(null);
  useEffect(() => {
    if (!key || !track) return;
    let live = true;
    void coverColours(track.id, track.updated_at).then((c) => live && setCover(c ? { key, hue: hueOf(c[0]!) } : null));
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` stands for the track
  return cover && cover.key === key ? cover.hue : accent;
}

export function useSurfaceLook() {
  const { surface, dark } = useSurface();
  const look = drawn(surface);
  const picture = useBackdrop((s) => s.look === "image");
  const bright = useReadFloor((s) => s.bright);
  const hue = useCoverHue(look === "tint");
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
}
