import { AmbientBackdrop, Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { useBackToClose } from "@/util/useBackToClose";
import { NowPlayingControls, NowPlayingCover, NowPlayingInfo, trackCover } from "./NowPlayingBody";

/**
 * The expanded player on a phone (mock P2a): full-screen sheet, the cover edge to edge at the top fading into the
 * controls; dragging the cover (the sheet's header) down, tapping the handle or Back closes it. Desktop has
 * FullPlayer instead.
 */
export function PlayerSheet() {
  const track = usePlayer((s) => s.track);
  const expanded = usePlayer((s) => s.expanded);
  const patch = usePlayer((s) => s.patch);
  const open = expanded && !!track;
  const close = () => patch({ expanded: false });
  useBackToClose(open, close);
  return (
    <Drawer open={open} onOpenChange={(expanded) => patch({ expanded })}>
      <DrawerContent side="bottom" size="full" showClose={false} grabber={false} aria-describedby={undefined}>
        {track && (
          <AmbientBackdrop src={trackCover(track)} className="flex min-h-0 flex-1 flex-col">
            {/* The header is the drag area (my-you-eye drags a bottom sheet by its header); on a phone it holds the cover. */}
            {/* p-0: the cover reaches the sheet's edges. */}
            {/* Phone: the header takes every bit of height the info and controls leave, so the cover reaches down to
                the title (cropped at the sides when the screen is taller than square) instead of leaving a band of
                plain blur between them. At most 1.3× as tall as wide (a quarter of the art cropped at most); on a very tall
                screen the rest stays above it, under the handle. At least 12rem of it stays on a short screen. */}
            <DrawerHeader className="relative min-h-48 flex-1 basis-0 justify-end gap-0 border-b-0 p-0">
              <DrawerTitle className="sr-only">Now Playing</DrawerTitle>
              <button
                type="button"
                aria-label="Close player"
                className="absolute inset-x-0 top-0 z-[1] flex h-7 cursor-pointer justify-center pt-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                onClick={close}
              >
                <span aria-hidden className="h-1 w-10 rounded-full bg-fg/50" />
              </button>
              {/* pointer-events-none: the drag lands on the header, not on the img, whose native drag eats it. */}
              <NowPlayingCover track={track} tall className="pointer-events-none" />
            </DrawerHeader>
            {/* Natural height; it gives way (and scrolls, title first) only when the screen is too short for it. */}
            <div className="relative -mt-6 flex min-h-0 shrink flex-col overflow-y-auto overscroll-contain px-5 pb-5">
              <div className="flex flex-col gap-5">
                <NowPlayingInfo track={track} large />
                <NowPlayingControls />
              </div>
            </div>
          </AmbientBackdrop>
        )}
      </DrawerContent>
    </Drawer>
  );
}
