import { Plus } from "lucide-react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuTrigger, ScrollArea, SegmentedControl, Tooltip,
} from "my-you-eye";
import type { LibraryItem } from "@/api";
import { toastError } from "@/app/toast";
import { useBrowsePins } from "@/stores/browsePins";
import { BROWSE_FIELDS, customKeys } from "./facets";

interface Props {
  items: LibraryItem[];
  field: string;
  onField: (field: string) => void;
}

/** Albums / Artists / Genres / Years + pinned custom keys, and the "+" pin menu. */
export function BrowseTabs({ items, field, onField }: Props) {
  const { pins, toggle } = useBrowsePins();
  const options = [...BROWSE_FIELDS.map((f) => ({ value: f.field, label: f.label })), ...pins.map((k) => ({ value: k, label: k }))];
  // Keep stale pins listed so they can be unpinned.
  const keys = [...new Set([...customKeys(items), ...pins])];

  const unpin = (k: string) => {
    toggle(k);
    if (field === k) onField("album"); // the active tab was unpinned
  };

  return (
    // One sideways scroller holds the tabs and, last, the "+": with many pinned keys it scrolls out of sight with
    // them instead of taking room beside them (user 2026-12-02). The fade marks the edge that has more.
    <ScrollArea orientation="horizontal" fade className="flex min-w-0 items-center gap-1">
      {/* md = the height of the toolbar's sm Input/Buttons, so this row matches the search row. max-w-none: at its own
          width the tabs overflow into the scroller instead of truncating. */}
      <SegmentedControl size="md" className="max-w-none shrink-0" aria-label="Group by" options={options} value={field} onValueChange={onField} />
      <DropdownMenu>
        <Tooltip content="Pin a metadata key as a group">
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost" size="sm" aria-label="Pin a metadata key as a group"
              onClick={(e) => {
                if (keys.length === 0) {
                  e.preventDefault();
                  toastError("No custom keys in the library yet.");
                }
              }}
            >
              <Plus aria-hidden />
            </Button>
          </DropdownMenuTrigger>
        </Tooltip>
        {keys.length > 0 && (
          <DropdownMenuContent align="start">
            {keys.map((k) => (
              <DropdownMenuCheckboxItem key={k} checked={pins.includes(k)} onCheckedChange={() => (pins.includes(k) ? unpin(k) : toggle(k))}>
                {k}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        )}
      </DropdownMenu>
    </ScrollArea>
  );
}
