import { AmbientBackdrop, Card, CardContent, EmptyState } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { NowPlayingControls, NowPlayingCover, NowPlayingInfo, trackCover } from "./NowPlayingBody";

/** Desktop now-playing card (the 20rem column of the library view): the cover runs to the card's edges and fades.
 *  When the window is too short for all of it, the cover gives up height (cropped, not squeezed) and the controls stay.
 *  The cover opens the full-window player (`onOpen`). */
export function NowPlayingPanel({ onOpen }: { onOpen?: () => void }) {
  const track = usePlayer((s) => s.track);
  return (
    <Card role="region" aria-label="Now playing" className="relative isolate flex min-h-0 flex-col overflow-hidden">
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
            </div>
            <CardContent className="relative -mt-12 flex shrink-0 flex-col gap-4">
              <NowPlayingInfo track={track} />
              <NowPlayingControls />
            </CardContent>
          </>
        ) : (
          <CardContent className="relative pt-panel">
            <EmptyState title="Pick a track to play." description="Choose a track from the library." />
          </CardContent>
        )}
      </AmbientBackdrop>
    </Card>
  );
}
