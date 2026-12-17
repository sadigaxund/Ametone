import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { useBackToClose } from "@/util/useBackToClose";
import { NowPlayingCover, NowPlayingInfo } from "./NowPlayingBody";
import { QueuePanel } from "./QueuePanel";
import { SeekBar } from "./SeekBar";
import { Transport } from "./Transport";

/** Desktop Now Playing over the whole window: cover, title, seek bar and controls in one column, Up Next over the right
 *  side when opened. Esc or Back closes Up Next first, then the player. */
export function FullPlayer() {
  const track = usePlayer((s) => s.track);
  const open = usePlayer((s) => s.expanded) && !!track;
  const [queueOpen, setQueueOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const close = () => {
    setQueueOpen(false);
    usePlayer.getState().patch({ expanded: false });
  };
  useBackToClose(open, close);

  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    root.setAttribute("data-full-player", "");
    dialog.current?.focus(); // the dialog itself, so the ⌄ tooltip does not pop up on every open
    return () => {
      root.removeAttribute("data-full-player");
      back?.focus?.();
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return; // a menu inside handled its own Escape
      if (queueOpen) setQueueOpen(false);
      else usePlayer.getState().patch({ expanded: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, queueOpen]);

  if (!open) return null;
  return (
    <div
      ref={dialog}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
      data-player
      className="full-player fixed inset-0 z-[var(--z-overlay)] overflow-hidden outline-none"
      onPointerDown={(e) => {
        // A click outside the open Up Next closes it (the queue button toggles it itself). A click in a menu opened from
        // a row (portalled elsewhere, its events still bubble here through React) is not outside.
        const t = e.target as HTMLElement;
        if (!e.currentTarget.contains(t)) return;
        if (queueOpen && !panel.current?.contains(t) && !t.closest("[data-queue-toggle]")) setQueueOpen(false);
      }}
    >
      <div className="pt-safe-top absolute left-3 top-3 z-[1]">
        <Tooltip content="Minimize Player">
          <Button type="button" variant="ghost-soft" shape="round" size="icon" aria-label="Minimize Player" onClick={close}>
            <ChevronDown aria-hidden />
          </Button>
        </Tooltip>
      </div>
      <div className="flex h-full overflow-y-auto">
        <div className="m-auto flex w-full max-w-xl flex-col gap-6 px-6 py-12">
          <div className="mx-auto w-[min(24rem,42vh,100%)] drop-shadow-2xl">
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
    </div>
  );
}
