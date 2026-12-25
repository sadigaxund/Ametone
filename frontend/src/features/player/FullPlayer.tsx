import { useRef, useState } from "react";
import { AmbientBackdrop, Drawer, DrawerContent, DrawerTitle } from "my-you-eye";
import { selectBar } from "@/app/keys/start";
import { usePlayer } from "@/stores/playerStore";
import { useBackToClose } from "@/util/useBackToClose";
import { NowPlayingCover, NowPlayingInfo } from "./NowPlayingBody";
import { PlayerFrame } from "./PlayerFrame";
import { smallCover } from "./PlayerCover";
import { QueuePanel } from "./QueuePanel";
import { SeekBar } from "./SeekBar";
import { TransportLeft, TransportRight, TransportRow } from "./Transport";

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
  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DrawerContent
        data-player
        side="bottom" dragArea="content" size="screen" showClose={false} grabber={false} aria-describedby={undefined}
        className="full-player"
        // The sheet itself takes the focus, so the ⌄ tooltip does not pop up on every open; closing gives it back.
        onOpenAutoFocus={(e) => {
          from.current = document.activeElement as HTMLElement | null;
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={(e) => {
          if (selectBar()) return e.preventDefault();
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
            <PlayerFrame
              close={{ label: "Minimize Player", run: close }}
              top={<div className="player-cover"><NowPlayingCover track={track} fade={false} /></div>}
              over={
                <div
                  ref={panel}
                  data-open={queueOpen ? "" : undefined}
                  inert={!queueOpen}
                  data-no-drag=""
                  className="full-player-queue absolute inset-y-0 right-0 flex w-[min(24rem,90%)] flex-col rounded-bl-ui-lg border-b border-l border-border bg-surface-opaque p-4"
                >
                  <QueuePanel fill onClose={() => setQueueOpen(false)} />
                </div>
              }
              info={<NowPlayingInfo track={track} large onLeave={close} />}
              line={<SeekBar />}
              row={<TransportRow />}
              left={<TransportLeft onLeave={close} />}
              right={<TransportRight queue={{ open: queueOpen, toggle: () => setQueueOpen((v) => !v) }} />}
            />
          </AmbientBackdrop>
        )}
      </DrawerContent>
    </Drawer>
  );
}
