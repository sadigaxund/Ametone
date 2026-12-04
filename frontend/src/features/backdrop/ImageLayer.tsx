import { useEffect, useRef, useState } from "react";
import { useImageInfo, useImageUrl } from "./deviceImage";
import { toRgb } from "./colours";
import { placeImage } from "./placement";
import { useBackdrop } from "./prefs";
import { contentBoxes, minDim, paintReadability } from "./readability";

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
  const data = useImageInfo();
  const url = useImageUrl(p.blur);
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
  }, [p, data.has]); // the canvas exists only once the image's details are in
  if (!data.has) return null;
  const dim = Math.max(p.dim, minDim(data.brightness));
  const at = p.fit === "fill" && data.width && data.height ? placeImage(W, H, data.width, data.height, p.zoom, p.focusX, p.focusY) : null;
  return (
    <>
      <div
        className="image-bg"
        style={{
          backgroundImage: url ? `url("${url}")` : undefined,
          backgroundSize: at ? `${at.w}px ${at.h}px` : p.fit === "fill" ? "cover" : "contain",
          backgroundPosition: at ? `${at.x}px ${at.y}px` : "center",
        }}
      />
      <div className="image-dim" style={{ opacity: dim }} />
      {p.readability !== "off" && <canvas ref={canvas} className="image-read" />}
    </>
  );
}
