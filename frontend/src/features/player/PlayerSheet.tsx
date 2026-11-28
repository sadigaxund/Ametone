import { BottomSheet } from "@/components/local";
import { AmbientBackdrop } from "my-you-eye";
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
        <div className="flex min-h-full flex-col overflow-hidden rounded-ui-lg">
          <AmbientBackdrop src={trackCover(track)} className="flex flex-1 flex-col justify-center p-4">
            <NowPlayingBody track={track} large />
          </AmbientBackdrop>
        </div>
      )}
    </BottomSheet>
  );
}
