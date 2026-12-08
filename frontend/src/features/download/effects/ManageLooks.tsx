import { keepTooltipShut } from "@/app/keepTooltipShut";
import { useState } from "react";
import { Eye, EyeOff, EllipsisVertical, Pencil, Trash2 } from "lucide-react";
import {
  Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DropdownMenu, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuTrigger, Input, SortableHandle, SortableList, Tooltip,
} from "my-you-eye";
import type { FxPresetsDoc } from "@/api";
import { confirm } from "@/app/confirm";
import { useFxPresets } from "@/stores/fxPresets";
import { nameTaken, orderedLooks, tidyName, type LookItem } from "./looks";

/**
 * Manage Looks (mock L1): every Look in row order. Drag a row to reorder (the whole row, as in the sidebar);
 * yours can be renamed or deleted from ⋮; built-ins can be hidden and shown again, never deleted. Each change is
 * stored straight away.
 */
export function ManageLooks({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const doc = useFxPresets((s) => s.doc);
  const update = useFxPresets((s) => s.update);
  const [renaming, setRenaming] = useState<string | null>(null);
  const items = orderedLooks(doc);
  const order = (d: FxPresetsDoc) => orderedLooks(d).map((l) => l.name);

  const move = (from: number, to: number) =>
    void update((d) => {
      const names = order(d);
      const [n] = names.splice(from, 1);
      names.splice(to, 0, n!);
      return { ...d, looks_order: names };
    });

  const toggleHidden = (l: LookItem) =>
    void update((d) => ({ ...d, looks_hidden: l.hidden ? d.looks_hidden.filter((n) => n !== l.name) : [...d.looks_hidden, l.name] }));

  const remove = async (l: LookItem) => {
    const ok = await confirm({ title: `Delete "${l.name}"?`, description: "The current effect settings stay as they are.", confirmLabel: "Delete", destructive: true });
    if (ok) void update((d) => ({ ...d, looks: d.looks.filter((x) => x.name !== l.name), looks_order: d.looks_order.filter((n) => n !== l.name) }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" onEscapeKeyDown={(e) => renaming && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Manage Looks</DialogTitle>
          <DialogDescription>Drag a row to reorder. Hidden Looks stay listed here.</DialogDescription>
        </DialogHeader>
        <SortableList
          label="Looks"
          dragFrom="row"
          items={items}
          getKey={(l) => l.name}
          getLabel={(l) => l.name}
          onReorder={move}
          className="max-h-[min(26rem,60dvh)] gap-0.5 overflow-y-auto"
          renderItem={(l, { handleProps }) => (
            <div className={`flex min-h-10 min-w-0 select-none items-center gap-2 rounded-ui px-3 [-webkit-touch-callout:none] ${l.hidden ? "text-muted" : ""}`}>
              {renaming === l.name ? (
                <RenameField name={l.name} onDone={() => setRenaming(null)} />
              ) : (
                <span className="min-w-0 flex-1 truncate text-sm">{l.name}</span>
              )}
              {l.mine && renaming !== l.name && <span className="text-xs text-muted">Yours</span>}
              <span data-no-row-drag className="flex shrink-0 items-center">
                <SortableHandle handleProps={handleProps} />
                {l.mine ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Actions for ${l.name}`}>
                        <EllipsisVertical aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent onCloseAutoFocus={keepTooltipShut} align="end">
                      <DropdownMenuItem onSelect={() => setRenaming(l.name)}><Pencil aria-hidden /> Rename</DropdownMenuItem>
                      <DropdownMenuItem destructive onSelect={() => void remove(l)}><Trash2 aria-hidden /> Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <Tooltip content={l.hidden ? "Show in the row" : "Hide from the row"}>
                    <Button
                      type="button" variant="ghost" size="icon-sm" aria-pressed={l.hidden}
                      aria-label={l.hidden ? `Show ${l.name}` : `Hide ${l.name}`} onClick={() => toggleHidden(l)}
                    >
                      {l.hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                    </Button>
                  </Tooltip>
                )}
              </span>
            </div>
          )}
        />
        <DialogFooter>
          <Button type="button" variant="primary" onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Inline rename: Enter saves, Escape or leaving the field cancels. */
function RenameField({ name, onDone }: { name: string; onDone: () => void }) {
  const doc = useFxPresets((s) => s.doc);
  const update = useFxPresets((s) => s.update);
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string>();
  const commit = async () => {
    const n = tidyName(value);
    if (!n || n === name) return onDone();
    if (nameTaken(doc, n, name)) return setError("That name is taken");
    const err = await update((d) => ({
      ...d,
      looks: d.looks.map((l) => (l.name === name ? { ...l, name: n } : l)),
      looks_order: d.looks_order.map((x) => (x === name ? n : x)),
    }));
    if (!err) onDone();
  };
  return (
    <div data-no-row-drag className="min-w-0 flex-1">
      <Input
        size="sm" autoFocus autoComplete="off" aria-label={`New name for ${name}`} invalid={!!error} value={value}
        title={error} onChange={(e) => { setValue(e.target.value); setError(undefined); }}
        onBlur={onDone}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); void commit(); }
          if (e.key === "Escape") { e.preventDefault(); onDone(); }
        }}
      />
    </div>
  );
}
