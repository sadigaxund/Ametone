/** Counts for small spaces (heart counts, B2). */

/** 4 · 54 · 243 · 1.4K · 35K · 5.7M: at most four characters. */
export function shortCount(n: number): string {
  if (n < 1000) return String(n);
  const [d, u] = n < 1e6 ? [1e3, "K"] : [1e6, "M"];
  const v = n / d;
  return (v < 10 ? (Math.floor(v * 10) / 10).toString() : String(Math.min(999, Math.floor(v)))) + u;
}
