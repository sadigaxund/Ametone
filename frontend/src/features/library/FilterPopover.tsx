import { useCallback, useId, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, CloudOff, ListFilter, Pencil, TriangleAlert } from "lucide-react";
import { Badge, Button, Switch, Tooltip } from "my-you-eye";
import { usePanelDismiss } from "@/app/usePanelDismiss";
import { useKeepAvailable } from "@/features/offline/keep";
import { useListUi } from "@/stores/libraryUi";
import { RuleEditor } from "./RuleEditor";
import type { LibraryItem } from "@/api";

interface Props {
  items: LibraryItem[];
  /** Opens the batch-edit screen (its entry point lives in this popover's footer). */
  /** Absent: no Batch Edit (a guest's Shared list). */
  onBatchEdit?: () => void;
  /** The list is On This Phone beside a server: offers "Only not on the server". */
  phone?: boolean;
}

/** Filter button (active-count badge) opening the rule editor; chips render in the toolbar's second row. The panel is
 *  drawn in the page under its button, so it moves with the page when it scrolls. */
export function FilterPopover({ items, onBatchEdit, phone = false }: Props) {
  const ui = useListUi();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const close = useCallback(() => setOpen(false), []);
  usePanelDismiss(open, useMemo(() => [wrap], []), close);
  const canKeep = useKeepAvailable();
  const missing = items.some((it) => it.missing);
  const count = ui.filters.length + (ui.offlineOnly ? 1 : 0) + (phone && ui.notOnServer ? 1 : 0) + (missing && ui.missingOnly ? 1 : 0);

  return (
    <div ref={wrap} className="relative shrink-0">
      {/* Icon-only; the active count sits on the corner. */}
      <Tooltip content="Filter">
        <Button
          variant="secondary" size="sm" className="relative shrink-0" aria-label={count ? `Filters, ${count} active` : "Filters"}
          aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen((o) => !o)}
        >
          <ListFilter aria-hidden />
          {count > 0 && (
            <Badge variant="primary" tone="solid" size="sm" className="absolute -right-1.5 -top-1.5 min-w-[1.125rem] justify-center tabular-nums">
              {count}
            </Badge>
          )}
        </Button>
      </Tooltip>
      {open && (
      <div
        id={panelId} role="dialog" aria-label="Filter" data-in-page data-state="open"
        className="absolute left-0 top-full z-[var(--z-overlay)] mt-1 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-ui border border-border bg-surface-elevated p-panel shadow-lg outline-none backdrop-blur-ui data-[state=open]:animate-in"
      >
        <RuleEditor items={items} initialField="title" onAdd={(f) => ui.patchList({ filters: [...ui.filters, f] })} />
        {phone && (
          <label className="flex min-w-0 cursor-pointer items-center gap-2 border-t border-border pt-3 text-sm">
            <CloudOff aria-hidden className="size-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1">Only not on the server</span>
            <Switch size="sm" aria-label="Only tracks not on the server" checked={ui.notOnServer} onCheckedChange={(on) => ui.patchList({ notOnServer: on })} />
          </label>
        )}
        {canKeep && !phone && (
          <label className="flex min-w-0 cursor-pointer items-center gap-2 border-t border-border pt-3 text-sm">
            <ArrowDownToLine aria-hidden className="size-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1">Only kept offline</span>
            <Switch size="sm" aria-label="Only tracks kept offline" checked={ui.offlineOnly} onCheckedChange={(on) => ui.patchList({ offlineOnly: on })} />
          </label>
        )}
        {missing && (
          <label className="flex min-w-0 cursor-pointer items-center gap-2 border-t border-border pt-3 text-sm">
            <TriangleAlert aria-hidden className="size-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1">Only missing files</span>
            <Switch size="sm" aria-label="Only tracks whose file is not found" checked={ui.missingOnly} onCheckedChange={(on) => ui.patchList({ missingOnly: on })} />
          </label>
        )}
        {/* -mb-2: the ghost button's own padding would otherwise add ~10px under its text, so the bottom read deeper
            than the top (measured: text 25px from the bottom edge vs the first label 15px from the top). */}
        {onBatchEdit && <div className="-mb-2 border-t border-border pt-3">
          <Button
            variant="ghost" size="sm" className="w-full justify-start" aria-label="Batch edit metadata"
            onClick={() => {
              setOpen(false);
              onBatchEdit();
            }}
          >
            <Pencil aria-hidden /> Batch edit metadata…
          </Button>
        </div>}
      </div>
      )}
    </div>
  );
}
