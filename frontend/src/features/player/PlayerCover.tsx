// The playing track's picture: at once this device's own copy (features/offline/pictureStore.ts), else the small one of the
// lists, and the whole one over it when it is there.
import { useEffect, useState } from "react";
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
  const [own, setOwn] = useState({ url: "", src: "" }); // this device's copy of the picture at `url`, 600 px
  const [missing, setMissing] = useState(""); // the address that gave nothing
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    void storedPicture(track).then((b) => { if (b && live) setOwn({ url, src: URL.createObjectURL(b) }); });
    const back = () => {
      setMissing("");
      setTries((n) => n + 1);
    };
    window.addEventListener(SERVER_BACK_EVENT, back);
    return () => { live = false; window.removeEventListener(SERVER_BACK_EVENT, back); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `url` stands for the track's picture
  }, [url]);
  useEffect(() => () => { if (own.src) URL.revokeObjectURL(own.src); }, [own]);
  const mine = own.url === url ? own.src : "";
  return (
    <Image
      key={tries} src={missing === url && mine ? mine : url} previewSrc={mine || smallCover(track)} onError={() => setMissing(url)} alt="" loading="eager" aspect="auto" fit="cover"
      radius={radius} fallback={<Music aria-hidden className={icon} />} className={className} data-whole-cover=""
    />
  );
}
