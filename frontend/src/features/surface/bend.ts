// Clear Glass and Cover Tint on a computer: a rounded slab with a curved edge that bends what is behind it (Snell's law).
// Only the rim bends, so each pane gets thin strips along it, each with an SVG filter of its size: a filter over the whole
// pane took half the frames.
const NS = "http://www.w3.org/2000/svg";
const IOR = 1.5;
const ease = (v: number) => v * v * (3 - 2 * v);

interface Shape { w: number; h: number; r: number; edge: number; depth: number; /** A bar across the window: only its lower edge is cut. */ bar: boolean }

/** A strip of the pane, in its pixels. */
interface Strip { x: number; y: number; w: number; h: number }

/** How far every point of a strip is shifted (red across, green down), at `k` dots per pixel. */
function draw({ w, h, r, edge, depth, bar }: Shape, at: Strip, k: number) {
  const W = Math.round(at.w * k), H = Math.round(at.h * k), shift = new Float32Array(W * H * 2);
  let max = 0.001;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = at.x + (x + 0.5) / k - w / 2, py = at.y + (y + 0.5) / k - h / 2;
      const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
      let nx = 0, ny = 1, d: number; // the way out, and the distance to the rim
      if (bar) d = py > 0 ? h / 2 - py : Infinity;
      else if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy) || 1;
        nx = qx / l; ny = qy / l; d = r - l;
      } else if (qx > qy) { nx = 1; ny = 0; d = r - qx; } else d = r - qy;
      nx *= Math.sign(px) || 1;
      ny *= Math.sign(py) || 1;
      if (d >= edge || d < -1.5) continue;
      // A quarter-round edge: steep at the rim, level where the flat part starts.
      const u = Math.max(0, 1 - Math.max(d, 0) / edge), v = u * 0.985, height = Math.sqrt(1 - v * v);
      const a1 = Math.atan(v / height), a2 = Math.asin(Math.sin(a1) / IOR);
      const s = depth * (0.55 + 0.45 * height) * Math.tan(a1 - a2) * ease(Math.min(1, u * 1.25)), i = y * W + x;
      shift[i * 2] = -nx * s;
      shift[i * 2 + 1] = -ny * s;
      max = Math.max(max, Math.abs(s * nx), Math.abs(s * ny));
    }
  }
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!, map = g.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const noise = (Math.random() - 0.5) / 2; // hides the 8-bit steps
    map.data[i * 4] = 128 + (127 * shift[i * 2]!) / max + noise;
    map.data[i * 4 + 1] = 128 + (127 * shift[i * 2 + 1]!) / max + noise;
    map.data[i * 4 + 2] = 128;
    map.data[i * 4 + 3] = 255;
  }
  g.putImageData(map, 0, 0);
  return { bend: c.toDataURL(), scale: max * 2 };
}

const make = (tag: string, at: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, String(at[k]));
  return e;
};

let defs: SVGSVGElement | null = null;
let count = 0;

/** Give one pane its strips: one along a bar's lower edge, else one per side, with the corners in the upper and lower one. */
function shape(pane: HTMLElement) {
  const w = pane.clientWidth, h = pane.clientHeight;
  if (w < 24 || h < 24 || pane.dataset.bent === `${w}x${h}`) return;
  release(pane);
  const bar = pane.dataset.pane === "bar", r = bar ? 0 : Math.min(parseFloat(getComputedStyle(pane).borderTopLeftRadius) || 6, h / 2);
  const edge = bar ? 14 : Math.max(r, 6), t = Math.min(Math.ceil(edge * 1.35), Math.floor(h / 2)), k = Math.max(2, Math.ceil(devicePixelRatio));
  const low = { x: 0, y: h - t, w, h: t }, side = h - 2 * t;
  const strips: Strip[] = bar ? [low] : [{ x: 0, y: 0, w, h: t }, low, ...(side > 0 ? [{ x: 0, y: t, w: t, h: side }, { x: w - t, y: t, w: t, h: side }] : [])];
  defs ??= document.body.appendChild(make("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position:absolute;pointer-events:none" }) as SVGSVGElement);
  for (const s of strips) {
    const { bend, scale } = draw({ w, h, r: Math.max(r, 1), edge, depth: 1.4 * edge, bar }, s, k), id = `bend${++count}`;
    const f = make("filter", { id, x: 0, y: 0, width: s.w, height: s.h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
    f.append(
      make("feImage", { href: bend, x: 0, y: 0, width: s.w, height: s.h, result: "map", preserveAspectRatio: "none" }),
      make("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale, xChannelSelector: "R", yChannelSelector: "G" }),
    );
    defs.append(f);
    const strip = document.createElement("div");
    strip.dataset.rim = id;
    strip.ariaHidden = "true";
    strip.style.cssText = `left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;backdrop-filter:url(#${id})`;
    pane.append(strip);
  }
  pane.dataset.bend = "";
  pane.dataset.bent = `${w}x${h}`;
}

function release(pane: HTMLElement) {
  for (const s of pane.querySelectorAll<HTMLElement>(":scope > [data-rim]")) {
    document.getElementById(s.dataset.rim!)?.remove();
    s.remove();
  }
  delete pane.dataset.bend;
  delete pane.dataset.bent;
}

/** Keep every pane on the page bent, as panes come, go and change size. Returns the stop. */
export function bendPanes(): () => void {
  const panes = new Set<HTMLElement>(), due = new Set<HTMLElement>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sizes = new ResizeObserver((all) => {
    for (const e of all) due.add(e.target as HTMLElement);
    clearTimeout(timer);
    timer = setTimeout(() => { due.forEach(shape); due.clear(); }, 60);
  });
  const look = () => {
    for (const p of panes) if (!p.isConnected) { sizes.unobserve(p); release(p); panes.delete(p); }
    for (const p of document.querySelectorAll<HTMLElement>("[data-pane]")) if (!panes.has(p)) { panes.add(p); sizes.observe(p); }
  };
  const changes = new MutationObserver(look);
  changes.observe(document.body, { childList: true, subtree: true });
  look();
  return () => {
    changes.disconnect();
    sizes.disconnect();
    clearTimeout(timer);
    panes.forEach(release);
  };
}
