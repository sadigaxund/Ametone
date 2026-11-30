import { useMemo, useState } from "react";
import { ChevronDown, ListFilter, Pencil, Plus } from "lucide-react";
import { Badge, Button, FormField, Popover, PopoverContent, PopoverTrigger, Tooltip, AutocompleteInput } from "my-you-eye";
import { GroupedPicker } from "@/components/local/GroupedPicker";
import { keepOpenWhileSuggesting } from "@/util/escapeGuard";
import { fieldSuggest, type SuggestFn } from "@/features/metadata/suggest";
import { useLibraryUi } from "@/stores/libraryUi";
import { FILTER_OPTIONS, fieldGroups, fieldLabel } from "./filter";
import type { LibraryItem } from "@/api";

interface Props {
  items: LibraryItem[];
  /** Opens the batch-edit screen (its entry point lives in this popover's footer). */
  onBatchEdit: () => void;
}

/** Filter button (active-count badge) opening the field + value + Add form; chips render in the toolbar's second row. */
export function FilterPopover({ items, onBatchEdit }: Props) {
  const ui = useLibraryUi();
  const [open, setOpen] = useState(false);
  const [field, setField] = useState("title");
  const [value, setValue] = useState("");
  const groups = useMemo(() => fieldGroups(FILTER_OPTIONS, items), [items]);
  const suggest: SuggestFn = useMemo(() => fieldSuggest(field), [field]);
  const count = ui.filters.length;

  const add = () => {
    const val = value.trim();
    if (!field || !val) return;
    ui.patch({ filters: [...ui.filters, { field, value: val }] });
    setValue("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {/* Icon-only; the active count sits on the corner (mock T2). */}
      <Tooltip content="Filter">
        <PopoverTrigger asChild>
          <Button variant="secondary" size="sm" className="relative shrink-0" aria-label={count ? `Filters, ${count} active` : "Filters"}>
            <ListFilter aria-hidden />
            {count > 0 && (
              <Badge variant="primary" tone="solid" size="sm" className="absolute -right-1.5 -top-1.5 min-w-[1.125rem] justify-center tabular-nums">
                {count}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="start" onEscapeKeyDown={keepOpenWhileSuggesting} className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3">
        <FormField label="Field">
          <GroupedPicker groups={groups} value={field} onValueChange={setField} searchPlaceholder="Find a field…" searchLabel="Filter field">
            <Button variant="secondary" size="sm" className="w-full justify-between" aria-label={`Filter field: ${fieldLabel(field)}`}>
              <span className="min-w-0 truncate">{fieldLabel(field)}</span>
              <ChevronDown aria-hidden />
            </Button>
          </GroupedPicker>
        </FormField>
        <FormField label="Contains">
          {/* Enter adds the chip unless the suggestion list consumed it (picking a suggestion). */}
          <div
            className="flex min-w-0 items-start gap-2"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.defaultPrevented) {
                e.preventDefault();
                add();
              }
            }}
          >
            <div className="min-w-0 flex-1">
              <AutocompleteInput
                size="sm"
                aria-label={`Filter value for ${field}`}
                placeholder="contains…"
                value={value}
                onValueChange={setValue}
                suggest={suggest}
              />
            </div>
            <Button variant="secondary" size="sm" aria-label="Add filter" onClick={add}><Plus aria-hidden /> Add</Button>
          </div>
        </FormField>
        {/* -mb-2: the ghost button's own padding would otherwise add ~10px under its text, so the bottom read deeper
            than the top (measured: text 25px from the bottom edge vs the first label 15px from the top). */}
        <div className="-mb-2 border-t border-border pt-3">
          <Button
            variant="ghost" size="sm" className="w-full justify-start" aria-label="Batch edit metadata"
            onClick={() => {
              setOpen(false);
              onBatchEdit();
            }}
          >
            <Pencil aria-hidden /> Batch edit metadata…
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
