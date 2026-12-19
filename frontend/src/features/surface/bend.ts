// Clear Glass and Cover Tint on a computer: a rounded slab with a curved edge that bends what is behind it (Snell's law),
// lit from the upper left. Each pane gets an SVG filter of its own size and a picture of its rim; glass.css draws both.
const NS = "http://www.w3.org/2000/svg";
const IOR = 1.5;
const LAMP = { x: -0.55, y: -0.83 };
const ease = (v: number) => v * v * (3 - 2 * v);

interface Shape { w: number; h: number; r: number; edge: number; depth: number; /** A bar across the window: only its lower edge is cut. */ bar: boolean }

/** How far every point is shifted (red across, green down) and the lamp's light on the rim, at `k` dots per pixel. */
function draw({ w, h, r, edge, depth, bar }: Shape, k: number) {
  const W = Math.round(w * k), H = Math.round(h * k), shift = new Float32Array(W * H * 2), rim = new Uint8ClampedArray(W * H * 4);
  let max = 0.001;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = (x + 0.5) / k - w / 2, py = (y + 0.5) / k - h / 2;
      const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
      let nx = 0, ny = 1, d: number; // the way out, and the distance to the rim
      if (bar) d = py > 0 ? h / 2 - py : Infinity;
      else if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy) || 1;
        nx = qx / l; ny = qy / l; d = r - l;
      } else if (qx > qy) { nx = 1; ny = 0; d = r - qx; } else d = r - qy;
      nx *= Math.sign(px) || 1;
      ny *= Math.sign(py) || 1;
      if (d >= Math.max(edge, 28) || d < -1.5) continue;
      // A quarter-round edge: steep at the rim, level where the flat part starts.
      const u = Math.max(0, 1 - Math.max(d, 0) / edge), v = u * 0.985, height = Math.sqrt(1 - v * v);
      const a1 = Math.atan(v / height), a2 = Math.asin(Math.sin(a1) / IOR);
      const s = depth * (0.55 + 0.45 * height) * Math.tan(a1 - a2) * ease(Math.min(1, u * 1.25)), i = y * W + x;
      shift[i * 2] = -nx * s;
      shift[i * 2 + 1] = -ny * s;
      max = Math.max(max, Math.abs(s * nx), Math.abs(s * ny));
      const line = Math.exp(-(((d - 0.5) / 0.42) ** 2)), glow = Math.exp(-Math.max(d, 0) / 7) * ease(Math.max(0, 1 - d / 28));
      const lit = nx * LAMP.x + ny * LAMP.y, inside = Math.min(1, Math.max(0, d * k + 0.5));
      rim[i * 4] = rim[i * 4 + 1] = rim[i * 4 + 2] = 255;
      rim[i * 4 + 3] = inside * (255 * line * (lit > 0 ? 0.2 + 0.26 * lit ** 1.5 : 0.16 + 0.14 * lit * lit) + 11 * glow * Math.abs(lit));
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
  const bend = c.toDataURL();
  g.putImageData(new ImageData(rim, W, H), 0, 0);
  return { bend, rim: c.toDataURL(), scale: max * 2 };
}

const make = (tag: string, at: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, String(at[k]));
  return e;
};

let defs: SVGSVGElement | null = null;
let count = 0;

/** Give one pane its filter and rim, as custom properties on it. */
function shape(pane: HTMLElement) {
  const w = pane.offsetWidth, h = pane.offsetHeight;
  if (w < 24 || h < 24 || pane.dataset.bent === `${w}x${h}`) return;
  const bar = pane.dataset.pane === "bar", r = bar ? 0 : Math.min(parseFloat(getComputedStyle(pane).borderTopLeftRadius) || 6, h / 2);
  const edge = bar ? 14 : Math.max(r, 6), k = Math.max(2, Math.ceil(devicePixelRatio));
  const { bend, rim, scale } = draw({ w, h, r: Math.max(r, 1), edge, depth: 1.4 * edge, bar }, k);
  defs ??= document.body.appendChild(make("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position:absolute;pointer-events:none" }) as SVGSVGElement);
  const id = pane.dataset.bend ?? `bend${++count}`;
  document.getElementById(id)?.remove();
  const f = make("filter", { id, x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
  f.append(
    make("feImage", { href: bend, x: 0, y: 0, width: w, height: h, result: "map", preserveAspectRatio: "none" }),
    make("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale, xChannelSelector: "R", yChannelSelector: "G" }),
  );
  defs.append(f);
  pane.dataset.bend = id;
  pane.dataset.bent = `${w}x${h}`;
  pane.style.setProperty("--bend", `url(#${id})`);
  pane.style.setProperty("--rim", `url(${rim})`);
}

function release(pane: HTMLElement) {
  if (!pane.dataset.bend) return;
  document.getElementById(pane.dataset.bend)?.remove();
  delete pane.dataset.bend;
  delete pane.dataset.bent;
  pane.style.removeProperty("--bend");
  pane.style.removeProperty("--rim");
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
