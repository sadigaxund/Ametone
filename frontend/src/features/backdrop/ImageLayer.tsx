import { useEffect, useRef, useState } from "react";
import { useImageInfo, useImageUrl } from "./deviceImage";
import { toRgb } from "./colours";
import { placeImage } from "./placement";
import { useBackdrop } from "./prefs";
import { contentBoxes, darknessFloor, luminance, lumaGrid, minDim, paintReadability, useReadFloor } from "./readability";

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
  const dim = Math.max(p.dim, minDim(data.brightness));
  const at = p.fit === "fill" && data.width && data.height ? placeImage(W, H, data.width, data.height, p.zoom, p.focusX, p.focusY) : null;
  // What the screen shows under the layer (the image as placed, dimmed), for Auto's contrast; remade when that changes.
  const atKey = at ? `${at.x},${at.y},${at.w},${at.h}` : p.fit;
  useEffect(() => {
    if (!url || p.readability === "off" || p.readability === "band") { useReadFloor.setState({ floor: 0 }); return; }
    let live = true;
    const img = new Image();
    img.onload = () => {
      if (!live) return;
      // The loaded picture's own size: details saved with an older picture may not have it.
      const iw = img.naturalWidth, ih = img.naturalHeight;
      if (!iw || !ih) return;
      const s = p.fit === "fill" ? Math.max(W / iw, H / ih) : Math.min(W / iw, H / ih);
      const place = at ?? { x: (W - iw * s) / 2, y: (H - ih * s) / 2, w: iw * s, h: ih * s };
      const bg = toRgb(getComputedStyle(document.documentElement).getPropertyValue("--color-bg").trim() || "#111");
      const muted = toRgb(getComputedStyle(document.documentElement).getPropertyValue("--color-muted").trim() || "#999");
      useReadFloor.setState({ floor: darknessFloor(lumaGrid(img, W, H, place, bg, dim), luminance(muted), luminance(bg)) });
    };
    img.src = url;
    return () => { live = false; };
  }, [url, W, H, atKey, dim, p.fit, p.readability]); // eslint-disable-line react-hooks/exhaustive-deps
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
  // Where the image leaves part of the screen open (zoomed out, or Whole Image on another shape): a blurred, darker
  // copy of it, stretched to cover, so the edges carry its colours instead of bars (owner, 2026-12-06).
  const gap = at ? at.w < W - 0.5 || at.h < H - 0.5 : p.fit === "fit" && !!data.width && !!data.height && Math.abs(data.width / data.height - W / H) > 0.01;
  return (
    <>
      {gap && url && <div className="image-edge" style={{ backgroundImage: `url("${url}")` }} />}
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
