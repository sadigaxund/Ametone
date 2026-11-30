import { Image, AmbientBackdrop } from "my-you-eye";
import { TitleMarquee } from "./TitleMarquee";
import { Music } from "lucide-react";
import { trackTitle } from "@/api";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { trackCover } from "./NowPlayingBody";
import { PlayPauseButton, StepButtons } from "./Transport";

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
 * Fixed bottom bar. `sheet` (mobile): purely informational, tap opens the full player.
 * `dock` (desktop views without the panel): carries prev/play/next since there is room; cover or title opens the player.
 */
export function MiniBar({ variant, onOpen }: { variant: "sheet" | "dock"; onOpen?: () => void }) {
  const track = usePlayer((s) => s.track);
  if (!track) return null;
  return (
    <div
      role="region"
      aria-label="Now playing"
      data-player-bar
      className="pb-safe-bottom fixed inset-x-0 bottom-0 z-[var(--z-dropdown)] overflow-hidden border-t border-border bg-surface-opaque"
    >
      <AmbientBackdrop src={trackCover(track)} className="flex h-16 items-center gap-3 pr-3">
        <ProgressSweep />
        {/* Phone: the hit area covers the whole bar. Desktop: only the cover and title, so the controls stay clickable. */}
        <div className={variant === "dock" ? "relative flex min-w-0 flex-1 items-center gap-3" : "contents"}>
          <Image src={trackCover(track)} alt="" aspect="square" radius="sm" fallback={<Music aria-hidden className="size-1/3" />} className="relative size-16 shrink-0" />
          <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col">
            <TitleMarquee className="text-sm font-semibold">{trackTitle(track)}</TitleMarquee>
            <TitleMarquee className="text-xs text-fg/80">{track.artists.join(", ") || " "}</TitleMarquee>
          </div>
          {/* A see-through hit area. Not a library Button: its hover background is opaque and would paint over the cover
              and title. */}
          <button
            type="button"
            aria-label="Open player"
            className="absolute inset-0 size-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            onClick={onOpen}
          />
        </div>
        {variant === "dock" && (
          <div className="relative flex shrink-0 items-center gap-2">
            <StepButtons>
              <PlayPauseButton size="icon-sm" />
            </StepButtons>
          </div>
        )}
      </AmbientBackdrop>
    </div>
  );
}
