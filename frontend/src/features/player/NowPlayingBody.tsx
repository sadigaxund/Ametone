import { coverUrl, trackTitle, type LibraryItem } from "@/api";
import { CoverImage, Marquee } from "@/components/local";
import { usePlayer } from "@/stores/playerStore";
import { QueuePanel } from "./QueuePanel";
import { SeekBar } from "./SeekBar";
import { Transport } from "./Transport";
import { cn } from "my-you-eye";

export const trackCover = (t: LibraryItem) => coverUrl(t.id, t.updated_at);

/** Cover, marquee title/artist, seek, transport and queue: shared by the desktop panel and mobile sheet. */
export function NowPlayingBody({ track, large }: { track: LibraryItem; large?: boolean }) {
  const contextLabel = usePlayer((s) => s.contextLabel);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <CoverImage
        src={trackCover(track)}
        className={cn("mx-auto", large ? "w-3/4 max-w-xs" : "w-full max-w-42")}
      />
      <div className="flex min-w-0 flex-col gap-0.5 text-center">
        <Marquee className={cn("font-bold", large ? "text-xl" : "text-base")}>{trackTitle(track)}</Marquee>
        <Marquee className="text-sm text-muted">{track.artists.join(", ") || " "}</Marquee>
        {contextLabel && (
          <p className="m-0 truncate text-xs text-muted" title={contextLabel}>
            Playing from {contextLabel}
          </p>
        )}
      </div>
      <SeekBar />
      <Transport />
      <QueuePanel />
    </div>
  );
}
