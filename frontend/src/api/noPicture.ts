// Pictures the server said do not exist, by address (a changed track has a new address): they are not asked for again.
import { trackCoverUrl } from "./library";

const none = new Set<string>(["data:,"]);
export const noPicture = (url: string) => none.has(url);

/** Asks once whether the picture at `url` exists. False when there is no answer, or only a stored one. */
export async function pictureGone(url: string): Promise<boolean> {
  if (none.has(url)) return true;
  const r = await fetch(url, { cache: "no-store" }).catch(() => null);
  const gone = r?.status === 404 && !r.headers.has("X-Ametone-Offline");
  if (gone) none.add(url);
  return gone;
}

/** A track's picture for a list or a group; "" when it has none, so its icon shows at once. */
export const trackPicture = (...a: Parameters<typeof trackCoverUrl>) => {
  const url = trackCoverUrl(...a);
  return none.has(url) ? "" : url;
};

/** Once: every track picture on the page that fails is noted. */
export function noteMissingPictures() {
  document.addEventListener("error", (e) => {
    const url = e.target instanceof HTMLImageElement ? e.target.getAttribute("src") ?? "" : "";
    if (/\/(cover\/\d+|\d+\/cover)\?/.test(url)) void pictureGone(url);
  }, true);
}
