import { useRef } from "react";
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
  const press = useRef<{ x: number; y: number } | null>(null);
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
            {/* The handle strip at the top is part of the drag area (a button there took the press, so the place you
                would grab first did not drag, owner 2026-12-06); a tap on it still closes. The header holds the pointer
                while it drags, so the tap is told by where it lands. A hidden button closes for keyboards and readers. */}
            <DrawerHeader
              className="relative min-h-48 flex-1 basis-0 justify-end gap-0 border-b-0 p-0"
              onPointerDownCapture={(e) => { press.current = { x: e.clientX, y: e.clientY }; }}
              onClick={(e) => {
                const top = e.currentTarget.getBoundingClientRect().top, p = press.current;
                // A tap, not the end of a short drag that sprang back.
                if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8 && p.y - top <= 28) close();
              }}
            >
              <DrawerTitle className="sr-only">Now Playing</DrawerTitle>
              <button type="button" className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:left-1/2 focus-visible:top-2 focus-visible:-translate-x-1/2" onClick={close}>
                Close player
              </button>
              <span aria-hidden className="pointer-events-none absolute left-1/2 top-2.5 z-[1] h-1 w-10 -translate-x-1/2 rounded-full bg-fg/50" />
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
