// The playing track's picture: the small one the lists show at once, the whole one over it when it is there. Without the
// server the whole one comes from this device (features/offline/pictureStore.ts).
import { useEffect, useRef, useState } from "react";
import { Music } from "lucide-react";
import { Image } from "my-you-eye";
import { trackCoverUrl, type LibraryItem } from "@/api";
import { SERVER_BACK_EVENT } from "@/api/away";
import { storedPicture } from "@/features/offline/pictureStore";

/** The address of the lists' picture, also for the blurred backdrops. */
export const smallCover = (t: LibraryItem) => trackCoverUrl(t, 96);

/** Fills the size `className` gives it. */
export function PlayerCover({ track, radius, icon = "size-1/3", className }: { track: LibraryItem; radius: "none" | "sm" | "md" | "lg"; icon?: string; className: string }) {
  const url = trackCoverUrl(track);
  const [kept, setKept] = useState({ url: "", src: "" }); // this device's own copy of the picture at `url`
  const [tries, setTries] = useState(0);
  const failed = useRef(""); // the address that gave nothing
  const now = useRef("");
  useEffect(() => {
    now.current = url;
    const back = () => {
      if (failed.current !== url) return;
      failed.current = "";
      setKept({ url: "", src: "" });
      setTries((n) => n + 1);
    };
    window.addEventListener(SERVER_BACK_EVENT, back);
    return () => { now.current = ""; window.removeEventListener(SERVER_BACK_EVENT, back); };
  }, [url]);
  useEffect(() => () => { if (kept.src) URL.revokeObjectURL(kept.src); }, [kept]);
  const missing = () => {
    if (failed.current === url) return;
    failed.current = url;
    void storedPicture(track).then((b) => { if (b && now.current === url) setKept({ url, src: URL.createObjectURL(b) }); });
  };
  return (
    <Image
      key={tries} src={kept.url === url ? kept.src : url} previewSrc={smallCover(track)} onError={missing} alt="" loading="eager" aspect="auto" fit="cover"
      radius={radius} fallback={<Music aria-hidden className={icon} />} className={className} data-whole-cover=""
    />
  );
}
