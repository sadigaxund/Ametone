// Pictures the server said do not exist, and those seen, whatever size was asked for (a changed track has a new address):
// one place for every list, group and player.
import { trackCoverUrl } from "./library";

/** The address without its size: a picture is there in every size or in none. */
const whole = (url: string) => url.replace(/([?&])(s|f)=[^&]*(?=&|$)/g, "$1").replace(/[?&]+$/, "").replace(/([?&])&+/g, "$1");
const none = new Set<string>(["data:,"]), seen = new Set<string>();
export const noPicture = (url: string) => none.has(whole(url));

const asking = new Map<string, Promise<boolean>>();
/** Asks once whether the picture at `url` exists. False when there is no answer, or only a stored one. */
export function pictureGone(url: string): Promise<boolean> {
  const key = whole(url);
  if (none.has(key)) return Promise.resolve(true);
  const now = asking.get(key) ?? fetch(url, { cache: "no-store" }).catch(() => null).then((r) => {
    asking.delete(key);
    const gone = r?.status === 404 && !r.headers.has("X-Ametone-Offline");
    if (gone) none.add(key);
    return gone;
  });
  asking.set(key, now);
  return now;
}

/** A track's picture wherever one is shown; "" when it has none, so its icon shows at once. */
export const trackPicture = (...a: Parameters<typeof trackCoverUrl>) => {
  const url = trackCoverUrl(...a);
  return noPicture(url) ? "" : url;
};

/** To show under a larger one while that loads: only an address that worked before, or a broken picture would flash. */
export const seenPicture = (url: string) => (url.startsWith("blob:") || seen.has(url) ? url : "");

/** Once: every track picture on the page that loads or fails is noted. */
export function noteMissingPictures() {
  const src = (e: Event) => (e.target instanceof HTMLImageElement ? e.target.getAttribute("src") ?? "" : "");
  document.addEventListener("load", (e) => { const url = src(e); if (/\/covers?(\/|\?)/.test(url)) seen.add(url); }, true);
  document.addEventListener("error", (e) => {
    const url = src(e);
    if (/\/(cover\/\d+|\d+\/cover)\?/.test(url)) void pictureGone(url);
  }, true);
}
