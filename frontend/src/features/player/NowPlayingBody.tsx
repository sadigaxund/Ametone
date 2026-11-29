import { coverUrl, trackTitle, type LibraryItem } from "@/api";
import { Music } from "lucide-react";
import { Image, cn } from "my-you-eye";
import { TitleMarquee } from "./TitleMarquee";
import { usePlayer } from "@/stores/playerStore";
import { QueuePanel } from "./QueuePanel";
import { SeekBar } from "./SeekBar";
import { Transport } from "./Transport";

export const trackCover = (t: LibraryItem) => coverUrl(t.id, t.updated_at);

/** Cover, marquee title/artist, seek, transport and queue: shared by the desktop panel and mobile sheet. */
export function NowPlayingBody({ track, large }: { track: LibraryItem; large?: boolean }) {
  const contextLabel = usePlayer((s) => s.contextLabel);
  const showQueue = usePlayer((s) => s.showQueue);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {contextLabel && (
        // Where playback comes from: a small label above the cover, out of the title block.
        <p className="m-0 truncate text-center text-[0.6875rem] font-medium uppercase tracking-wider text-muted" title={contextLabel}>
          Playing from {contextLabel}
        </p>
      )}
      <Image
        src={trackCover(track)}
        alt=""
        aspect="square"
        radius="sm"
        fallback={<Music aria-hidden className="size-1/3" />}
        // Full-screen sheet: the cover also shrinks with the screen height (the rest of the player needs ~23rem),
        // so title, seek and transport stay visible on short screens; never below 6rem.
        className={cn("mx-auto", large ? "w-[clamp(6rem,calc(100dvh-23rem),min(75%,20rem))]" : "w-full max-w-42")}
      />
      <div className="flex min-w-0 flex-col gap-1 text-center">
        <TitleMarquee className={cn("font-bold", large ? "text-xl" : "text-lg")}>{trackTitle(track)}</TitleMarquee>
        <TitleMarquee className="text-sm text-fg/80">{track.artists.join(", ") || " "}</TitleMarquee>
      </div>
      <SeekBar />
      <Transport />
      {showQueue && <QueuePanel />}
    </div>
  );
}
