/** `mm:ss` or `h:mm:ss`; NaN renders as 00:00 (preview.js formatTime). */
export function formatTime(seconds: number): string {
  if (Number.isNaN(seconds)) return "00:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Accepts `ss`, `mm:ss` or `h:mm:ss`; null when any part is not a number. */
export function parseTimeInput(str: string): number | null {
  const parts = str.split(":").map((p) => parseInt(p, 10));
  if (parts.some((p) => Number.isNaN(p))) return null;
  const [a = 0, b = 0, c = 0] = parts;
  if (parts.length === 3) return a * 3600 + b * 60 + c;
  if (parts.length === 2) return a * 60 + b;
  return a;
}

/** `m:ss` for search results (search.js fmtSrDur); empty when unknown. */
export function formatResultDuration(s: number | null | undefined): string {
  if (!s && s !== 0) return "";
  const r = Math.round(s);
  return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`;
}
