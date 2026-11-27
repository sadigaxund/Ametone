import { Card, CardContent, EmptyState } from "my-you-eye";
import { AmbientBackdrop } from "@/components/local";
import { usePlayer } from "@/stores/playerStore";
import { NowPlayingBody, trackCover } from "./NowPlayingBody";

/** Desktop now-playing card (the 320 px column of the library view). */
export function NowPlayingPanel() {
  const track = usePlayer((s) => s.track);
  return (
    <Card role="region" aria-label="Now playing" className="relative isolate overflow-hidden">
      {track && <AmbientBackdrop url={trackCover(track)} />}
      <CardContent className="relative pt-panel">
        {track ? (
          <NowPlayingBody track={track} />
        ) : (
          <EmptyState title="Pick a track to play." description="Choose a track from the library." />
        )}
      </CardContent>
    </Card>
  );
}
