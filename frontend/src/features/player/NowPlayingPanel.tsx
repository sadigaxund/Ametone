import { AmbientBackdrop, Card, CardContent, EmptyState, Tooltip } from "my-you-eye";
import { X } from "lucide-react";
import { closePlayer } from "./playback";
import { usePlayer } from "@/stores/playerStore";
import { NowPlayingControls, NowPlayingCover, NowPlayingInfo, trackCover } from "./NowPlayingBody";

/** Desktop now-playing card (the 20rem column of the library view): the cover runs to the card's edges and fades.
 *  When the window is too short for all of it, the cover gives up height (cropped, not squeezed) and the controls stay.
 *  The cover opens the full-window player (`onOpen`); a round × on its corner (on hover) closes the player. */
export function NowPlayingPanel({ onOpen }: { onOpen?: () => void }) {
  const track = usePlayer((s) => s.track);
  return (
    <Card role="region" aria-label="Now playing" className="group relative isolate flex min-h-0 flex-col overflow-hidden">
      <AmbientBackdrop src={track ? trackCover(track) : null} className="flex min-h-0 flex-col">
        {track ? (
          <>
            <div className="relative flex min-h-24 shrink flex-col">
              <NowPlayingCover track={track} className="min-h-0 shrink" />
              {/* See-through hit area, as on the bar (a library Button's hover would paint over the cover). */}
              <button
                type="button"
                aria-label="Open player"
                className="absolute inset-0 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                onClick={onOpen}
              />
              {/* Close (mock B, owner 2026-12-06): a round × on the card's corner, shown while the pointer is over the
                  card or the × has keyboard focus. It stops the sound and clears the track and the queue. */}
              <Tooltip content="Close player">
                <button
                  type="button"
                  aria-label="Close player"
                  onClick={closePlayer}
                  className="absolute right-2.5 top-2.5 z-10 grid size-[30px] cursor-pointer place-items-center rounded-full bg-bg/70 text-fg opacity-0 transition-opacity duration-(--duration-fast) hover:bg-bg focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring group-hover:opacity-100 [&>svg]:size-4"
                >
                  <X aria-hidden />
                </button>
              </Tooltip>
            </div>
            <CardContent className="relative -mt-12 flex shrink-0 flex-col gap-4">
              <NowPlayingInfo track={track} />
              <NowPlayingControls />
            </CardContent>
          </>
        ) : (
          // As tall as the Library's list header (owner, 2026-12-08; headerEdge.ts), on Browse too (the last header's height).
          <CardContent className="relative flex flex-col justify-center pt-panel" style={{ minHeight: "calc(var(--list-header-bottom, 0px) - var(--topbar-h) - var(--spacing-safe-top) - 1.5rem - 2px)" }}>
            <EmptyState title="Pick a track to play." description="Choose a track from the library." />
          </CardContent>
        )}
      </AmbientBackdrop>
    </Card>
  );
}
