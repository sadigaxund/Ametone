import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AmbientBackdrop, Button, Drawer, DrawerContent, DrawerTitle, Tooltip } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { useBackToClose } from "@/util/useBackToClose";
import { useDragToClose } from "@/util/useDragToClose";
import { NowPlayingCover, NowPlayingInfo } from "./NowPlayingBody";
import { smallCover } from "./PlayerCover";
import { QueuePanel } from "./QueuePanel";
import { SeekBar } from "./SeekBar";
import { Transport } from "./Transport";

/** Desktop Now Playing over the whole window, the phone's sheet with a sharp cover: it slides up over a backdrop of the
 *  cover and back down (⌄, Esc, Back, a drag down). Up Next opens over the right side; Esc or Back closes it first. */
export function FullPlayer() {
  const track = usePlayer((s) => s.track);
  const open = usePlayer((s) => s.expanded) && !!track;
  const [queueOpen, setQueueOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const from = useRef<HTMLElement | null>(null);
  const close = () => {
    setQueueOpen(false);
    usePlayer.getState().patch({ expanded: false });
  };
  useBackToClose(open, close);
  const dragRef = useDragToClose(close);
  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DrawerContent
        data-player
        side="bottom" size="full" showClose={false} grabber={false} aria-describedby={undefined}
        className="full-player h-dvh max-w-none rounded-t-none border-0 pb-0 outline-none"
        // The sheet itself takes the focus, so the ⌄ tooltip does not pop up on every open; closing gives it back.
        onOpenAutoFocus={(e) => {
          from.current = document.activeElement as HTMLElement | null;
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={(e) => {
          if (!from.current?.isConnected) return;
          e.preventDefault();
          from.current.focus();
        }}
        onEscapeKeyDown={(e) => {
          if (!queueOpen) return;
          e.preventDefault();
          setQueueOpen(false);
        }}
        onPointerDown={(e) => {
          // A click outside the open Up Next closes it (the queue button toggles it itself). A click in a menu opened from
          // a row (portalled elsewhere, its events still bubble here through React) is not outside.
          const t = e.target as HTMLElement;
          if (!e.currentTarget.contains(t)) return;
          if (queueOpen && !panel.current?.contains(t) && !t.closest("[data-queue-toggle]")) setQueueOpen(false);
        }}
      >
        {track && (
          <AmbientBackdrop src={smallCover(track)} className="relative min-h-0 flex-1 overflow-hidden">
            <DrawerTitle className="sr-only">Now Playing</DrawerTitle>
            <div className="pt-safe-top absolute left-3 top-3 z-[1]">
              <Tooltip content="Minimize Player">
                <Button type="button" variant="ghost-soft" shape="round" size="icon" aria-label="Minimize Player" onClick={close}>
                  <ChevronDown aria-hidden />
                </Button>
              </Tooltip>
            </div>
            <div ref={dragRef} className="flex h-full select-none overflow-y-auto">
              <div className="m-auto flex w-full max-w-xl flex-col gap-6 px-6 py-12">
                {/* pointer-events-none: a drag lands on the sheet, not on the img, whose native drag eats it. */}
                <div className="pointer-events-none mx-auto w-[min(24rem,42vh,100%)] drop-shadow-2xl">
                  <NowPlayingCover track={track} fade={false} />
                </div>
                <NowPlayingInfo track={track} large onLeave={close} />
                <div className="flex min-w-0 flex-col gap-4">
                  <SeekBar />
                  <Transport queue={{ open: queueOpen, toggle: () => setQueueOpen((v) => !v) }} />
                </div>
              </div>
            </div>
            <div
              ref={panel}
              data-open={queueOpen ? "" : undefined}
              inert={!queueOpen}
              className="full-player-queue absolute inset-y-0 right-0 flex w-[min(24rem,90%)] flex-col border-l border-border bg-surface-opaque p-4"
            >
              <QueuePanel fill onClose={() => setQueueOpen(false)} />
            </div>
          </AmbientBackdrop>
        )}
      </DrawerContent>
    </Drawer>
  );
}
