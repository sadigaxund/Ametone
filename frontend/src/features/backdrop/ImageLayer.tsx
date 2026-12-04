import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { backgroundUrl, getBackground } from "@/api/background";
import { isPhoneLibrary } from "@/api/server";
import { pick, toRgb, type Rgb } from "./colours";
import { placeImage } from "./placement";
import { useBackdrop } from "./prefs";
import { contentBoxes, minDim, paintReadability } from "./readability";

/** Your image's details (version, brightness); none in the phone library (it is kept on a server). */
export function useBackgroundInfo(enabled = true) {
  return useQuery({ queryKey: ["background"], queryFn: getBackground, enabled: enabled && !isPhoneLibrary(), staleTime: 60_000 });
}

/** The window's size, kept current (Fill places the image in pixels). */
function useViewport() {
  const [size, setSize] = useState(() => [innerWidth, innerHeight] as const);
  useEffect(() => {
    const on = () => setSize([innerWidth, innerHeight]);
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  return size;
}

/**
 * Your own image behind the page (docs/plan.md phase 11): Fill (zoom and focus point, set by Adjust) or Whole Image, blurred
 * by the server, dimmed at least as much as its brightness needs, then the readability layer (band and/or the
 * content's outlines). Rain and ripples are drawn above it by the backdrop.
 */
export function ImageLayer() {
  const p = useBackdrop((s) => s.image);
  const { data } = useBackgroundInfo();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [W, H] = useViewport();
  useEffect(() => {
    const c = canvas.current;
    if (!c || p.readability === "off") return;
    let raf = 0;
    const draw = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const bg = toRgb(getComputedStyle(document.documentElement).getPropertyValue("--color-bg").trim() || "#111");
        paintReadability(c, p, innerWidth, innerHeight, p.readability === "band" ? [] : contentBoxes(), bg);
      });
    };
    draw();
    addEventListener("resize", draw);
    // Auto follows the content: redraw when it moves or changes size.
    const auto = p.readability !== "band";
    const main = document.getElementById("app-main");
    const ro = auto && main ? new ResizeObserver(draw) : null;
    if (ro && main) ro.observe(main);
    const mo = auto && main ? new MutationObserver(draw) : null;
    if (mo && main) mo.observe(main, { childList: true, subtree: true });
    if (auto) addEventListener("scroll", draw, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", draw);
      removeEventListener("scroll", draw, { capture: true });
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [p, data?.has]); // the canvas exists only once the image's details are in
  if (!data?.has) return null;
  const dim = Math.max(p.dim, minDim(data.brightness));
  const at = p.fit === "fill" && data.width && data.height ? placeImage(W, H, data.width, data.height, p.zoom, p.focusX, p.focusY) : null;
  return (
    <>
      <div
        className="image-bg"
        style={{
          backgroundImage: `url("${backgroundUrl(data, p.blur)}")`,
          backgroundSize: at ? `${at.w}px ${at.h}px` : p.fit === "fill" ? "cover" : "contain",
          backgroundPosition: at ? `${at.x}px ${at.y}px` : "center",
        }}
      />
      <div className="image-dim" style={{ opacity: dim }} />
      {p.readability !== "off" && <canvas ref={canvas} className="image-read" />}
    </>
  );
}

/** rgb -> OKLCH hue in degrees. */
function hueOf([r, g, b]: Rgb): number {
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
}

const ACCENT_VARS = ["--color-primary", "--color-ring", "--color-sidebar-badge", "--color-primary-fg"];

/**
 * The colour scheme from your image (docs/plan.md phase 11): its main hue with our lightness and chroma (so text on
 * the accent and the effects keep their contrast); surfaces stay dark; a colourless image keeps Rain Blue.
 */
export function useImageAccent() {
  const look = useBackdrop((s) => s.look);
  const scheme = useBackdrop((s) => s.image.scheme);
  const on = look === "image" && scheme === "image";
  const { data } = useBackgroundInfo(on);
  useEffect(() => {
    const root = document.documentElement.style;
    const clear = () => ACCENT_VARS.forEach((v) => root.removeProperty(v));
    if (!on || !data?.has) return clear;
    let live = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!live) return;
      let c: Rgb[] | null;
      try { c = pick(img); } catch { c = null; }
      if (!c) return clear();
      const h = hueOf(c[0]!).toFixed(1);
      root.setProperty("--color-primary", `oklch(0.746 0.16 ${h})`);
      root.setProperty("--color-ring", `oklch(0.746 0.16 ${h})`);
      root.setProperty("--color-sidebar-badge", `oklch(0.746 0.16 ${h})`);
      root.setProperty("--color-primary-fg", `oklch(0.2 0.04 ${h})`);
    };
    img.src = backgroundUrl(data, 40);
    return () => { live = false; clear(); };
  }, [on, data]);
}
