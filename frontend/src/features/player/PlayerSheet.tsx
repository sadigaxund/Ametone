import { X } from "lucide-react";
import { AmbientBackdrop, Button, Drawer, DrawerClose, DrawerContent, DrawerHeader, DrawerTitle } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { NowPlayingBody, trackCover } from "./NowPlayingBody";

/** Mobile full-screen player (the expanded `.now-playing`): Escape, the close button or a swipe down collapse it. */
export function PlayerSheet() {
  const track = usePlayer((s) => s.track);
  const expanded = usePlayer((s) => s.expanded);
  const patch = usePlayer((s) => s.patch);
  return (
    <Drawer open={expanded && !!track} onOpenChange={(expanded) => patch({ expanded })}>
      {/* own named close button: the built-in one has no accessible name, sadigaxund/my-you-eye#93 */}
      <DrawerContent side="bottom" size="full" showClose={false} aria-describedby={undefined}>
        <DrawerHeader className="flex-row items-center gap-2 border-b-0 pb-2">
          <DrawerTitle className="sr-only">Now playing</DrawerTitle>
          <DrawerClose asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Close player" className="ml-auto shrink-0">
              <X aria-hidden />
            </Button>
          </DrawerClose>
        </DrawerHeader>
        {track && (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-4">
            <div className="flex min-h-full flex-col overflow-hidden rounded-ui-lg">
              <AmbientBackdrop src={trackCover(track)} className="flex flex-1 flex-col justify-center p-4">
                <NowPlayingBody track={track} large />
              </AmbientBackdrop>
            </div>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
