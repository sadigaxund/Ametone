import { AmbientBackdrop, Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { NowPlayingBody, trackCover } from "./NowPlayingBody";

/** Mobile full-screen player (the expanded `.now-playing`): Escape, the close button or a swipe down collapse it. */
export function PlayerSheet() {
  const track = usePlayer((s) => s.track);
  const expanded = usePlayer((s) => s.expanded);
  const patch = usePlayer((s) => s.patch);
  return (
    <Drawer open={expanded && !!track} onOpenChange={(expanded) => patch({ expanded })}>
      <DrawerContent side="bottom" size="full" closeLabel="Close player" aria-describedby={undefined}>
        <DrawerHeader className="border-b-0 pb-2">
          <DrawerTitle className="sr-only">Now playing</DrawerTitle>
        </DrawerHeader>
        {track && (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-4">
            <div className="flex min-h-full flex-col overflow-hidden rounded-ui-lg">
              {/* my-auto centres while it fits and scrolls (instead of clipping) when it does not. */}
              <AmbientBackdrop src={trackCover(track)} className="flex flex-1 flex-col p-4">
                <div className="my-auto">
                  <NowPlayingBody track={track} large />
                </div>
              </AmbientBackdrop>
            </div>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
