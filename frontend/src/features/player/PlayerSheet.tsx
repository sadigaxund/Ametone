import { useRef } from "react";
import { AmbientBackdrop, Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { useBackToClose } from "@/util/useBackToClose";
import { NowPlayingControls, NowPlayingCover, NowPlayingInfo } from "./NowPlayingBody";
import { smallCover } from "./PlayerCover";

/** The phone's expanded player: a full-screen sheet with the cover fading into the controls. A drag down on the cover, a
 *  tap on the handle or Back closes it. */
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
      <DrawerContent
        data-player
        side="bottom" size="full" showClose={false} grabber={false} aria-describedby={undefined}
        // The sheet takes the focus, without a ring: a file can open it without a tap, and the hidden Minimize Player would show.
        className="outline-none"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        {track && (
          <AmbientBackdrop src={smallCover(track)} className="flex min-h-0 flex-1 flex-col">
            {/* The header is the drag area and, on a phone, holds the cover (p-0: to the sheet's edges). It takes the height
                the info and controls leave, at least 12rem and at most 1.3× as tall as wide. */}
            {/* The handle strip is part of the drag area; a tap on it, told by where it lands, closes. The hidden button
                closes for keyboards and screen readers. */}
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
                Minimize Player
              </button>
              <span aria-hidden className="pointer-events-none absolute left-1/2 top-2.5 z-[1] h-1 w-10 -translate-x-1/2 rounded-full bg-fg/50" />
              {/* pointer-events-none: the drag lands on the header, not on the img, whose native drag eats it. */}
              <NowPlayingCover track={track} tall className="pointer-events-none" />
            </DrawerHeader>
            {/* Natural height; it gives way (and scrolls, title first) only when the screen is too short for it. */}
            <div className="relative -mt-6 flex min-h-0 shrink flex-col overflow-y-auto overscroll-contain px-5 pb-5">
              <div className="flex flex-col gap-5">
                <NowPlayingInfo track={track} large onLeave={close} />
                <NowPlayingControls />
              </div>
            </div>
          </AmbientBackdrop>
        )}
      </DrawerContent>
    </Drawer>
  );
}
