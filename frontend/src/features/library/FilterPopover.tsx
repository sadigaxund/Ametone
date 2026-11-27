import { useMemo, useState } from "react";
import { ListFilter, Pencil, Plus } from "lucide-react";
import {
  Badge, Button, FormField, Popover, PopoverContent, PopoverTrigger, Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "my-you-eye";
import { AutocompleteInput, type SuggestFn } from "@/components/local";
import { fieldSuggest } from "@/features/metadata/suggest";
import { useLibraryUi } from "@/stores/libraryUi";
import { fieldLabel, fieldOptions } from "./filter";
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
  const fields = fieldOptions(items);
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
      <PopoverTrigger asChild>
        <Button variant="secondary" size="sm" className="min-w-0" aria-label={count ? `Filters, ${count} active` : "Filters"}>
          <ListFilter aria-hidden /> Filter
          {count > 0 && <Badge variant="primary" tone="solid">{count}</Badge>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3">
        <FormField label="Field">
          <Select value={field} onValueChange={setField}>
            <SelectTrigger size="sm" aria-label="Filter field" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {fields.map((f) => <SelectItem key={f} value={f}>{fieldLabel(f)}</SelectItem>)}
            </SelectContent>
          </Select>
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
        <div className="border-t border-border pt-3">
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
