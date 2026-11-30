import { coverUrl, trackTitle, type LibraryItem } from "@/api";
import { Music } from "lucide-react";
import { Image, cn } from "my-you-eye";
import { TitleMarquee } from "./TitleMarquee";
import { usePlayer } from "@/stores/playerStore";
import { QueuePanel } from "./QueuePanel";
import { SeekBar } from "./SeekBar";
import { FavoriteButton, Transport } from "./Transport";

export const trackCover = (t: LibraryItem) => coverUrl(t.id, t.updated_at);

/**
 * The cover, edge to edge and square, fading out at the bottom into whatever is behind it (mock P2): no frame.
 * `fade={false}` for a cover that stands on its own (the desktop full player's left column).
 */
export function NowPlayingCover({ track, fade = true, className }: { track: LibraryItem; fade?: boolean; className?: string }) {
  return (
    <div className={cn("relative aspect-square w-full", fade && "[mask-image:linear-gradient(to_bottom,#000_62%,transparent)]", className)}>
      <Image
        src={trackCover(track)}
        alt=""
        aspect="auto"
        fit="cover"
        radius={fade ? "none" : "md"}
        fallback={<Music aria-hidden className="size-1/4" />}
        className="size-full"
      />
    </div>
  );
}

/** Where playback comes from, then the title and artists (left-aligned, marquee when long) with the heart beside them. */
export function NowPlayingInfo({ track, large }: { track: LibraryItem; large?: boolean }) {
  const contextLabel = usePlayer((s) => s.contextLabel);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {contextLabel && (
        <p className="m-0 truncate text-[0.6875rem] font-medium uppercase tracking-wider text-muted" title={contextLabel}>
          Playing from {contextLabel}
        </p>
      )}
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <TitleMarquee className={cn("font-bold", large ? "text-xl" : "text-lg")}>{trackTitle(track)}</TitleMarquee>
          <TitleMarquee className="text-sm text-fg/80">{track.artists.join(", ") || " "}</TitleMarquee>
        </div>
        <FavoriteButton />
      </div>
    </div>
  );
}

/** Seek bar, the row of five and the queue. */
export function NowPlayingControls() {
  const showQueue = usePlayer((s) => s.showQueue);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SeekBar />
      <Transport />
      {showQueue && <QueuePanel />}
    </div>
  );
}
