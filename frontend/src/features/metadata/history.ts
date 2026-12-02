export const GENRES_KEY = "ametone_genres";
export const ARTISTS_KEY = "ametone_artists";
const CAP = 200;

/** Previously entered artists / genres, most recent first (localStorage; the offline fallback). */
export function loadHistory(key: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Remember a value: case-insensitive dedupe, newest first, capped at 200. */
export function addHistory(key: string, value: string) {
  const val = value.trim();
  if (!val) return;
  const arr = loadHistory(key).filter((x) => x.toLowerCase() !== val.toLowerCase());
  arr.unshift(val);
  try {
    localStorage.setItem(key, JSON.stringify(arr.slice(0, CAP)));
  } catch {
    /* storage unavailable */
  }
}

/** Run `addHistory` for every value that is new in `next`. */
export function rememberAdded(key: string, prev: string[], next: string[]) {
  next.filter((v) => !prev.includes(v)).forEach((v) => addHistory(key, v));
}
