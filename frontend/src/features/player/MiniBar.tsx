import { Button, Tooltip } from "my-you-eye";
import { Island } from "@/app/Island";
import { ControlLine, DisconnectButton } from "./ControlLine";
import { TitleMarquee } from "./TitleMarquee";
import { X } from "lucide-react";
import { artistText, trackTitle } from "@/api";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { PlayerCover } from "./PlayerCover";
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

/** The island. `sheet` (phones): a tap opens the player, a swipe to the side closes it. `dock` (a computer, where the panel
 *  does not show): previous, play, next and Close. */
export function MiniBar({ variant, onOpen }: { variant: "sheet" | "dock"; onOpen?: () => void }) {
  const track = usePlayer((s) => s.track);
  // A swipe to either side closes the player and clears the queue (both ways).
  const { ref, ...swipe } = useSwipeAway<HTMLDivElement>(closePlayer);
  if (!track) return null;
  const sheet = variant === "sheet";
  return (
    <Island aria-label="Now playing" {...(sheet ? { ref, ...swipe } : {})} className={sheet ? "touch-pan-y" : ""}>
      <ProgressSweep />
      {/* Only the cover and the title open the player, so the controls stay clickable. */}
      <div className="island-lead">
        <PlayerCover track={track} radius="lg" className="island-cover" />
        <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col">
          <TitleMarquee className="text-sm font-semibold">{trackTitle(track)}</TitleMarquee>
          <TitleMarquee className="text-xs text-fg/80">{artistText(track)}</TitleMarquee>
        </div>
        <OpenArea label="Open Player" onClick={onOpen} />
      </div>
      {sheet ? (
        <>
          <DisconnectButton />
          <span data-no-swipe className="relative shrink-0"><PlayPauseButton bare /></span>
        </>
      ) : (
        <>
          <ControlLine className="relative mr-2 max-w-64 rounded-full bg-primary-soft px-3 py-2" />
          <div className="relative flex shrink-0 items-center gap-2">
            <StepButtons><PlayPauseButton size="icon-sm" /></StepButtons>
            {/* Close: set apart by a divider so it is not hit for Next. */}
            <span data-island-end="" className="flex items-center gap-2">
            <span aria-hidden className="mx-1 h-6 w-px bg-border" />
            <Tooltip content="Close Player">
              <Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label="Close Player" onClick={closePlayer}>
                <X aria-hidden />
              </Button>
            </Tooltip>
            </span>
          </div>
        </>
      )}
    </Island>
  );
}

/** A see-through button over the cover and title. Not a library Button: its hover ground is opaque and would hide them. */
export function OpenArea({ label, onClick }: { label: string; onClick?: () => void }) {
  return (
    <button
      type="button" aria-label={label} onClick={onClick}
      className="absolute inset-0 size-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    />
  );
}
