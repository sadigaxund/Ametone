// A Year group's picture until one is chosen (owner, 2026-12-04): a two-colour gradient picked from the year, with
// the year written large, in the style of the demo library's album covers (backend/ametone/demo.py `_cover`). Drawn
// once per year into a PNG address; the colours are artwork, like a cover, not interface colours.
const PALETTE = ["#ff1f5a", "#5b2be0", "#0f9b8e", "#e8792a", "#3a7bd5", "#c2185b", "#7a9b0f", "#8e44ad"];
const made = new Map<string, string>();

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The picture's address (a data URL), or "" where a page cannot draw (no canvas). */
export function yearCover(year: string): string {
  const hit = made.get(year);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = 300;
  const x = c.getContext("2d");
  if (!x) return "";
  const h = hash(year), a = PALETTE[h % PALETTE.length]!, b = PALETTE[(Math.floor(h / 7) + 1) % PALETTE.length]!;
  const g = x.createLinearGradient(0, 0, 300, 300);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  x.fillStyle = g;
  x.fillRect(0, 0, 300, 300);
  x.fillStyle = "rgba(0,0,0,0.25)"; // a little darker, so the white year reads on every pair
  x.fillRect(0, 0, 300, 300);
  const font = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "sans-serif";
  x.font = `700 ${year.length > 4 ? 64 : 96}px ${font}`;
  x.fillStyle = "#fff";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(year, 150, 156, 270);
  const url = c.toDataURL("image/png");
  // Drawn before the display font arrived: not kept, so the next draw uses it.
  if (document.fonts?.status === "loaded") made.set(year, url);
  return url;
}
