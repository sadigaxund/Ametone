// Local stand-in until my-you-eye ships Drawer side="bottom" (BottomSheet).
// Upstream: sadigaxund/my-you-eye#64
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button, cn } from "my-you-eye";

export interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Accessible name; shown in the header unless `hideTitle`. */
  title: string;
  hideTitle?: boolean;
  description?: string;
  children: ReactNode;
  /** `auto` hugs content (max 85dvh); `full` fills the viewport below the safe area. */
  size?: "auto" | "full";
  closeLabel?: string;
  className?: string;
}

const CLOSE_DISTANCE = 96;
const CLOSE_VELOCITY = 0.6;

export function BottomSheet({
  open, onOpenChange, title, hideTitle, description, children, size = "auto", closeLabel = "Close", className,
}: BottomSheetProps) {
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ y: number; t: number; id: number } | null>(null);

  const down = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, t: performance.now(), id: e.pointerId };
    setDragging(true);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    if (start.current?.id === e.pointerId) setDy(Math.max(0, e.clientY - start.current.y));
  };
  const up = (e: PointerEvent<HTMLElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    setDragging(false);
    const dist = e.clientY - s.y;
    const velocity = dist / Math.max(performance.now() - s.t, 1);
    if (dist > CLOSE_DISTANCE || (dist > 24 && velocity > CLOSE_VELOCITY)) onOpenChange(false);
    else setDy(0);
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setDy(0); onOpenChange(o); }}>
      <Dialog.Portal>
        <Dialog.Overlay
          className="local-sheet-scrim fixed inset-0 z-[var(--z-overlay)] bg-[color-mix(in_oklab,var(--color-bg)_70%,transparent)]"
        />
        <Dialog.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          style={{ "--sheet-dy": `${dy}px`, transform: dy ? `translateY(${dy}px)` : undefined,
            transition: dragging ? "none" : undefined } as CSSProperties}
          className={cn(
            "local-sheet fixed inset-x-0 bottom-0 z-[var(--z-overlay)] mx-auto flex w-full max-w-2xl flex-col",
            "rounded-t-ui-lg border border-b-0 border-border bg-surface-elevated text-fg shadow-elevated outline-none",
            size === "full" ? "h-[calc(100dvh-var(--safe-top))]" : "max-h-[85dvh]",
            className,
          )}
        >
          <div
            data-sheet-grip
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className="flex shrink-0 cursor-grab touch-none flex-col items-center gap-1 pt-2"
          >
            <span aria-hidden className="h-1 w-10 rounded-full bg-border" />
            <div className="flex w-full min-w-0 items-center gap-2 px-4 pb-2">
              <Dialog.Title className={cn("min-w-0 flex-1 truncate text-base font-semibold", hideTitle && "sr-only")}>
                {title}
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={closeLabel} className="ml-auto shrink-0">
                  <X aria-hidden />
                </Button>
              </Dialog.Close>
            </div>
          </div>
          {description ? (
            <Dialog.Description className="px-4 pb-2 text-sm text-muted">{description}</Dialog.Description>
          ) : null}
          <div className="pb-safe min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
