// Theme colours for drawing on a canvas: a token resolved to a colour string by a probe element (relative colour
// tokens such as --color-chart-2 are only resolved by the browser's style engine).
const cache = new Map<string, string>();

export function tokenColor(name: string): string {
  const hit = cache.get(name);
  if (hit) return hit;
  const el = document.createElement("span");
  el.style.color = `var(${name})`;
  el.style.display = "none";
  document.body.append(el);
  const c = getComputedStyle(el).color;
  el.remove();
  cache.set(name, c);
  return c;
}

/** Forget resolved colours (the theme changed). */
export const resetTokenColors = () => cache.clear();
