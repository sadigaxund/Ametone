// The playing track's picture: the small one the lists show at once, the whole one over it when it is there. Without the
// server the whole one comes from this device (features/offline/pictureStore.ts).
import { useEffect, useState } from "react";
import { Music } from "lucide-react";
import { Image, cn } from "my-you-eye";
import { trackCoverUrl, type LibraryItem } from "@/api";
import { SERVER_BACK_EVENT } from "@/api/away";
import { storedPicture } from "@/features/offline/pictureStore";

/** The address of the lists' picture, also for the blurred backdrops. */
export const smallCover = (t: LibraryItem) => trackCoverUrl(t, 96);

/** The whole picture once it can be shown, else "". It is asked for again when the server is back. */
function useWhole(track: LibraryItem): string {
  const url = trackCoverUrl(track);
  const [got, setGot] = useState({ url: "", src: "" });
  useEffect(() => {
    let live = true, blob = "";
    const ask = () => {
      const img = new window.Image();
      img.onload = () => live && setGot({ url, src: url });
      img.onerror = () => void storedPicture(track).then((b) => {
        if (!live || !b || blob) return;
        blob = URL.createObjectURL(b);
        setGot({ url, src: blob });
      });
      img.src = url;
    };
    ask();
    window.addEventListener(SERVER_BACK_EVENT, ask);
    return () => {
      live = false;
      window.removeEventListener(SERVER_BACK_EVENT, ask);
      if (blob) URL.revokeObjectURL(blob);
    };
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps -- the address names the picture
  return got.url === url ? got.src : "";
}

/** Fills the size `className` gives it. */
export function PlayerCover({ track, radius, icon = "size-1/3", className }: { track: LibraryItem; radius: "none" | "sm" | "md" | "lg"; icon?: string; className: string }) {
  const whole = useWhole(track);
  return (
    <div className={cn("relative", className)}>
      <Image src={smallCover(track)} alt="" loading="eager" aspect="auto" fit="cover" radius={radius} fallback={<Music aria-hidden className={icon} />} className="size-full" />
      {whole && <Image src={whole} alt="" loading="eager" aspect="auto" fit="cover" radius={radius} className="absolute inset-0 size-full" data-whole-cover="" />}
    </div>
  );
}
