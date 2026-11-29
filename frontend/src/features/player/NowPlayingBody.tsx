import { coverUrl, trackTitle, type LibraryItem } from "@/api";
import { Music } from "lucide-react";
import { Image, cn } from "my-you-eye";
import { LoopMarquee } from "@/components/local/LoopMarquee";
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
      <Image
        src={trackCover(track)}
        alt=""
        aspect="square"
        radius="sm"
        fallback={<Music aria-hidden className="size-1/3" />}
        className={cn("mx-auto", large ? "w-3/4 max-w-xs" : "w-full max-w-42")}
      />
      <div className="flex min-w-0 flex-col gap-0.5 text-center">
        <LoopMarquee className={cn("font-bold", large ? "text-xl" : "text-base")}>{trackTitle(track)}</LoopMarquee>
        <LoopMarquee className="text-sm text-muted">{track.artists.join(", ") || " "}</LoopMarquee>
        {contextLabel && (
          <p className="m-0 truncate text-xs text-muted" title={contextLabel}>
            Playing from {contextLabel}
          </p>
        )}
      </div>
      <SeekBar />
      <Transport />
      {showQueue && <QueuePanel />}
    </div>
  );
}
