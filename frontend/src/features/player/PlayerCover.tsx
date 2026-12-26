// The playing track's picture: at once this device's own copy (features/offline/pictureStore.ts), else the small one of the
// lists, and the whole one over it when it is there.
import { useEffect, useMemo, useState } from "react";
import { Music } from "lucide-react";
import { Image } from "my-you-eye";
import { trackCoverUrl, type LibraryItem } from "@/api";
import { SERVER_BACK_EVENT } from "@/api/away";
import { retrying } from "@/app/retry";
import { listCover, storedPicture, useLargeHere } from "@/features/offline/pictureStore";

/** The address of the lists' picture, also for the blurred backdrops. */
export const smallCover = listCover;

/** Pictures the server said do not exist, by address (a changed track has a new address). */
const none = new Set<string>(["data:,"]);
/** Does the picture at `url` not exist? False when there is no answer, or only a stored one. */
const doesNotExist = (url: string) => fetch(url, { cache: "no-store" }).then((r) => r.status === 404 && !r.headers.has("X-Ametone-Offline"), () => false);

/** Fills the size `className` gives it. A track without a picture shows the icon at once and is not asked for again. */
export function PlayerCover({ track, radius, icon = "size-1/3", className }: { track: LibraryItem; radius: "none" | "sm" | "md" | "lg"; icon?: string; className: string }) {
  const url = trackCoverUrl(track);
  const [own, setOwn] = useState({ url: "", src: "" }); // this device's copy of the picture at `url`, 600 px
  const [missing, setMissing] = useState(""); // the address that gave nothing
  const [tries, setTries] = useState(0);
  const here = useLargeHere(track); // also when it is stored while the track plays
  // A picture that failed is asked for again until it is there (app/retry.ts).
  const retry = useMemo(() => retrying(() => { setMissing(""); setTries((n) => n + 1); }), []);
  useEffect(() => () => retry.end(), [retry]);
  useEffect(() => {
    let live = true;
    void storedPicture(track).then((b) => { if (b && live) setOwn({ url, src: URL.createObjectURL(b) }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `url` stands for the track's picture
  }, [url, here]);
  useEffect(() => {
    retry.ok();
    window.addEventListener(SERVER_BACK_EVENT, retry.now);
    return () => window.removeEventListener(SERVER_BACK_EVENT, retry.now);
  }, [url, retry]);
  useEffect(() => () => { if (own.src) URL.revokeObjectURL(own.src); }, [own]);
  const mine = own.url === url ? own.src : "";
  const failed = () => {
    setMissing(url);
    if (none.has(url)) return;
    void doesNotExist(url).then((gone) => {
      if (!gone) return void retry.miss();
      none.add(url);
      setTries((n) => n + 1);
    });
  };
  const nothing = none.has(url) && !mine;
  return (
    <Image
      key={tries} src={nothing ? undefined : missing === url && mine ? mine : url} previewSrc={nothing ? undefined : mine || smallCover(track)} onLoad={() => retry.ok()} onError={failed} alt="" loading="eager" aspect="auto" fit="cover"
      radius={radius} fallback={<Music aria-hidden className={icon} />} className={className} data-whole-cover=""
    />
  );
}
