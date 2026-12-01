import { coverUrl, trackTitle, type LibraryItem } from "@/api";
import { Music } from "lucide-react";
import { Image, cn } from "my-you-eye";
import { PlayingElsewhere } from "./DevicesMenu";
import { TitleMarquee } from "./TitleMarquee";
import { usePlayer } from "@/stores/playerStore";
import { QueuePanel } from "./QueuePanel";
import { SeekBar } from "./SeekBar";
import { FavoriteButton, Transport } from "./Transport";

export const trackCover = (t: LibraryItem) => coverUrl(t.id, t.updated_at);

/**
 * The cover, edge to edge and square, fading out at the bottom into whatever is behind it (mock P2): no frame.
 * `fade={false}` for a cover that stands on its own (the desktop full player's left column). `tall`: fills its
 * parent's height instead of being square (the phone player), with a longer fade, top and bottom, so neither edge shows.
 */
export function NowPlayingCover({ track, fade = true, tall, className }: { track: LibraryItem; fade?: boolean; tall?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "relative w-full",
        tall ? "h-full max-h-[130vw] [mask-image:linear-gradient(to_bottom,transparent,#000_14%,#000_55%,transparent)]" : "aspect-square",
        fade && !tall && "[mask-image:linear-gradient(to_bottom,#000_62%,transparent)]",
        className,
      )}
    >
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
      {/* The heart is centred on the title's line, not on title + artist; its negative margin keeps its larger hit area
          from changing the title's line height. */}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5">
        <TitleMarquee className={cn("font-bold", large ? "text-xl" : "text-lg")}>{trackTitle(track)}</TitleMarquee>
        <span className="-my-2 flex">
          <FavoriteButton />
        </span>
        <TitleMarquee className="text-sm text-fg/80">{track.artists.join(", ") || " "}</TitleMarquee>
        <PlayingElsewhere />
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
