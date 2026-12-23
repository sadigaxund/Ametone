import { Button, AmbientBackdrop, Tooltip } from "my-you-eye";
import { ControlLine, DisconnectButton } from "./ControlLine";
import { TitleMarquee } from "./TitleMarquee";
import { X } from "lucide-react";
import { artistText, trackTitle } from "@/api";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { PlayerCover, smallCover } from "./PlayerCover";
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

/** `sheet` (phones): the floating island; a tap opens the player, a swipe to the side closes it. `dock` (desktop views
 *  without the panel): a full-width bar with previous, play and next. */
export function MiniBar({ variant, onOpen }: { variant: "sheet" | "dock"; onOpen?: () => void }) {
  const track = usePlayer((s) => s.track);
  // A swipe to either side closes the player and clears the queue (both ways).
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
        data-pane="island"
        ref={ref}
        {...swipe}
        className="backdrop-blur-ui touch-pan-y fixed inset-x-2 bottom-[calc(var(--spacing-safe-bottom)+0.5rem)] z-[var(--z-dropdown)] flex h-14 items-center gap-3 overflow-hidden rounded-[var(--radius-island)] border border-border/80 bg-surface-opaque/85 pl-[calc(0.375rem-1px)] pr-1.5 shadow-lg"
      >
        <ProgressSweep />
        <PlayerCover track={track} radius="lg" className="size-11 shrink-0" />
        <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col">
          <TitleMarquee className="text-sm font-semibold">{trackTitle(track)}</TitleMarquee>
          <TitleMarquee className="text-xs text-fg/80">{artistText(track)}</TitleMarquee>
        </div>
        {hit}
        <DisconnectButton />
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
      data-pane="dock"
      className="pb-safe-bottom fixed inset-x-0 bottom-0 z-[var(--z-dropdown)] overflow-hidden border-t border-border bg-surface-opaque"
    >
      <AmbientBackdrop src={smallCover(track)} className="flex h-16 items-center gap-3 pr-3">
        <ProgressSweep />
        {/* Only the cover and title open the player, so the controls stay clickable. */}
        <div className="relative flex min-w-0 flex-1 items-center gap-3">
          <PlayerCover track={track} radius="sm" className="size-16 shrink-0" />
          <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col">
            <TitleMarquee className="text-sm font-semibold">{trackTitle(track)}</TitleMarquee>
            <TitleMarquee className="text-xs text-fg/80">{artistText(track)}</TitleMarquee>
          </div>
          {hit}
        </div>
        <ControlLine className="relative mr-2 max-w-64 rounded-full bg-primary-soft px-3 py-2" />
        <div className="relative flex shrink-0 items-center gap-2">
          <StepButtons>
            <PlayPauseButton size="icon-sm" />
          </StepButtons>
          {/* Close: set apart by a divider so it is not hit for Next. */}
          <span aria-hidden className="mx-1 h-6 w-px bg-border" />
          <Tooltip content="Close Player">
            <Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label="Close Player" onClick={closePlayer}>
              <X aria-hidden />
            </Button>
          </Tooltip>
        </div>
      </AmbientBackdrop>
    </div>
  );
}
