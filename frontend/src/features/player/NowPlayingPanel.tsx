import { AmbientBackdrop, Card, CardContent, EmptyState } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { NowPlayingControls, NowPlayingCover, NowPlayingInfo, trackCover } from "./NowPlayingBody";

/** Desktop now-playing card (the 320 px column of the library view): the cover runs to the card's edges and fades. */
export function NowPlayingPanel() {
  const track = usePlayer((s) => s.track);
  return (
    <Card role="region" aria-label="Now playing" className="relative isolate overflow-hidden">
      <AmbientBackdrop src={track ? trackCover(track) : null}>
        {track ? (
          <>
            <NowPlayingCover track={track} />
            <CardContent className="relative -mt-12 flex flex-col gap-4">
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
