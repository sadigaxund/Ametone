// The one pill under the top bar (docs/spec/notices.md): its place, its look, and its details in a sheet on a phone or a
// panel on a computer.
import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button, Drawer, DrawerContent, DrawerHeader, DrawerTitle, Popover, PopoverContent, PopoverTrigger } from "my-you-eye";
import { useBackToClose } from "@/util/useBackToClose";
import { useMediaQuery } from "@/util/useMediaQuery";

interface Props {
  /** What it is about: "library", "import", "details" or "changes". */
  kind: string;
  icon: ReactNode;
  /** On the pill, and above its details. */
  title: string;
  /** Beside the title in the details (Stop, Clear). */
  action?: ReactNode;
  /** On the pill itself (Retry). */
  button?: { label: string; busy?: boolean; onClick: () => void };
  /** Only the icon is left. */
  small?: boolean;
  /** A press opens this instead of the details here. */
  onOpen?: () => void;
  children?: ReactNode;
}

const PILL = "animate-pill-in pointer-events-auto relative flex h-10 select-none items-center whitespace-nowrap rounded-full border border-border bg-surface-opaque text-sm font-medium tabular-nums text-fg shadow-elevated";

export function TopPill({ kind, icon, title, action, button, small = false, onOpen, children }: Props) {
  const [open, setOpen] = useState(false);
  const phone = useMediaQuery("(max-width: 40rem)");
  const sheet = open && phone;
  useBackToClose(sheet, () => setOpen(false));
  const main = (
    <button
      type="button" data-hit {...(kind === "import" ? { "data-import-pill": "" } : {})} aria-label={small ? `${title}. Show details` : undefined}
      onClick={onOpen ?? (phone ? () => setOpen(true) : undefined)}
      className={`relative flex h-full cursor-pointer items-center rounded-full outline-none hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-ring ${small ? "w-[2.375rem] justify-center" : button ? "gap-2.5 pl-3 pr-2" : "gap-2.5 pl-3 pr-4"}`}
    >
      {icon}
      {!small && title}
      {!small && !button && !phone && <ChevronDown aria-hidden className="size-4 text-muted" />}
    </button>
  );
  return (
    <div data-top-pill={kind} className="pointer-events-none fixed inset-x-0 z-[var(--z-sticky)] flex justify-center" style={{ top: "calc(var(--topbar-h) + var(--spacing-safe-top) + 0.5rem)" }}>
      <div key={small ? "small" : "whole"} className={PILL}>
        {phone || onOpen ? main : (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>{main}</PopoverTrigger>
            <PopoverContent align="center" className="flex w-[26rem] max-w-[calc(100vw-2rem)] flex-col gap-1" aria-label={title}>
              <div className="flex items-center justify-between gap-3 border-b border-border-subtle pb-2">
                <h2 className="m-0 px-1 text-base font-semibold tabular-nums">{title}</h2>{action}
              </div>
              <div className="max-h-[min(60vh,28rem)] overflow-y-auto overscroll-contain">{children}</div>
            </PopoverContent>
          </Popover>
        )}
        {!small && button && (
          <Button type="button" variant="secondary" size="compact" className="mr-1 [--radius-ui:var(--radius-island)]" loading={button.busy} onClick={button.onClick}>{button.label}</Button>
        )}
      </div>
      {phone && !onOpen && (
        <Drawer open={sheet} onOpenChange={setOpen}>
          <DrawerContent side="bottom" dragArea="content" size="auto" showClose={false} aria-describedby={undefined}>
            <DrawerHeader>
              <div className="flex items-center justify-between gap-3"><DrawerTitle className="tabular-nums">{title}</DrawerTitle>{action}</div>
            </DrawerHeader>
            <div className="max-h-[60dvh] min-h-0 overflow-y-auto overscroll-contain px-3 pb-4">{children}</div>
          </DrawerContent>
        </Drawer>
      )}
    </div>
  );
}
