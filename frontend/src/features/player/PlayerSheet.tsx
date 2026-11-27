import { AmbientBackdrop, BottomSheet } from "@/components/local";
import { usePlayer } from "@/stores/playerStore";
import { NowPlayingBody, trackCover } from "./NowPlayingBody";

/** Mobile full-screen player (the expanded `.now-playing`): Escape, the close button or a swipe down collapse it. */
export function PlayerSheet() {
  const track = usePlayer((s) => s.track);
  const expanded = usePlayer((s) => s.expanded);
  const patch = usePlayer((s) => s.patch);
  return (
    <BottomSheet
      open={expanded && !!track}
      onOpenChange={(expanded) => patch({ expanded })}
      title="Now playing"
      hideTitle
      size="full"
      closeLabel="Close player"
    >
      {track && (
        <div className="relative isolate flex min-h-full flex-col justify-center overflow-hidden rounded-ui-lg p-4">
          <AmbientBackdrop url={trackCover(track)} />
          <div className="relative">
            <NowPlayingBody track={track} large />
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
