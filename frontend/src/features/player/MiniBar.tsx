import { Button, Image, AmbientBackdrop, Tooltip } from "my-you-eye";
import { TitleMarquee } from "./TitleMarquee";
import { Music, X } from "lucide-react";
import { trackTitle } from "@/api";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { trackCover } from "./NowPlayingBody";
import { PlayPauseButton, StepButtons } from "./Transport";
import { closePlayer } from "./playback";
import { useSwipeAway } from "./useSwipeAway";

/** Playback-position sweep behind the bar content. */
function ProgressSweep() {
  const pct = usePlayerTime((s) => (s.duration ? (s.currentTime / s.duration) * 100 : 0));
  return (
    <div
      aria-hidden
      data-testid="mini-progress"
      className="absolute inset-y-0 left-0 bg-[var(--color-primary-soft)]"
      style={{ width: `${pct.toFixed(2)}%` }}
    />
  );
}

/**
 * `sheet` (phones): the floating island (docs/plan.md 15.8, mock D https://claude.ai/artifact/9Mx8sqGhnk5TvndznYN7Eg):
 * 0.5rem from the sides and above the gesture bar, see-through so the backdrop shows behind it; the cover inset with
 * its corners parallel to the island's, the progress as a soft sweep, Play / Pause as the icon alone; a tap anywhere
 * else opens the player; a swipe to the right from its left side closes the player. `dock` (desktop views without the panel): a full-width bar with prev/play/next.
 */
export function MiniBar({ variant, onOpen }: { variant: "sheet" | "dock"; onOpen?: () => void }) {
  const track = usePlayer((s) => s.track);
  // A swipe to the right from its left side closes the player and clears the queue (owner, 2026-12-06).
  const { ref, ...swipe } = useSwipeAway<HTMLDivElement>(closePlayer);
  if (!track) return null;
  const hit = (
    // A see-through hit area. Not a library Button: its hover background is opaque and would paint over the cover
    // and title.
    <button
      type="button"
      aria-label="Open player"
      className="absolute inset-0 size-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      onClick={onOpen}
    />
  );
  if (variant === "sheet") {
    return (
      <div
        role="region"
        aria-label="Now playing"
        data-player-bar
        data-player-island-bar
        ref={ref}
        {...swipe}
        className="backdrop-blur-ui touch-pan-y fixed inset-x-2 bottom-[calc(var(--spacing-safe-bottom)+0.5rem)] z-[var(--z-dropdown)] flex h-14 items-center gap-3 overflow-hidden rounded-[var(--radius-island)] border border-border/80 bg-surface-opaque/85 pl-1.5 pr-1.5 shadow-lg"
      >
        <ProgressSweep />
        <Image src={trackCover(track)} alt="" aspect="square" radius="lg" fallback={<Music aria-hidden className="size-1/3" />} className="relative size-11 shrink-0" />
        <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col">
          <TitleMarquee className="text-sm font-semibold">{trackTitle(track)}</TitleMarquee>
          <TitleMarquee className="text-xs text-fg/80">{track.artists.join(", ") || " "}</TitleMarquee>
        </div>
        {hit}
        <span data-no-swipe className="relative shrink-0">
          <PlayPauseButton bare />
        </span>
      </div>
    );
  }
  return (
    <div
      role="region"
      aria-label="Now playing"
      data-player-bar
      className="pb-safe-bottom fixed inset-x-0 bottom-0 z-[var(--z-dropdown)] overflow-hidden border-t border-border bg-surface-opaque"
    >
      <AmbientBackdrop src={trackCover(track)} className="flex h-16 items-center gap-3 pr-3">
        <ProgressSweep />
        {/* Only the cover and title open the player, so the controls stay clickable. */}
        <div className="relative flex min-w-0 flex-1 items-center gap-3">
          <Image src={trackCover(track)} alt="" aspect="square" radius="sm" fallback={<Music aria-hidden className="size-1/3" />} className="relative size-16 shrink-0" />
          <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col">
            <TitleMarquee className="text-sm font-semibold">{trackTitle(track)}</TitleMarquee>
            <TitleMarquee className="text-xs text-fg/80">{track.artists.join(", ") || " "}</TitleMarquee>
          </div>
          {hit}
        </div>
        <div className="relative flex shrink-0 items-center gap-2">
          <StepButtons>
            <PlayPauseButton size="icon-sm" />
          </StepButtons>
          {/* Close (mock B, owner 2026-12-06): set apart by a divider so it is not hit for Next. */}
          <span aria-hidden className="mx-1 h-6 w-px bg-border" />
          <Tooltip content="Close player">
            <Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label="Close player" onClick={closePlayer}>
              <X aria-hidden />
            </Button>
          </Tooltip>
        </div>
      </AmbientBackdrop>
    </div>
  );
}
