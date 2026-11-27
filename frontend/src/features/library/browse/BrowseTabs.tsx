import { Check, Plus } from "lucide-react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, SegmentedControl, Tooltip,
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
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <div className="min-w-0 max-w-full overflow-x-auto">
        <SegmentedControl size="xs" aria-label="Group by" options={options} value={field} onValueChange={onField} />
      </div>
      <DropdownMenu>
        <Tooltip content="Pin a metadata key as a group">
          <DropdownMenuTrigger asChild>
            <Button
              variant="secondary" size="icon-sm" aria-label="Pin a metadata key as a group"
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
              <DropdownMenuItem key={k} onSelect={() => (pins.includes(k) ? unpin(k) : toggle(k))}>
                {pins.includes(k) ? <Check aria-hidden /> : <span aria-hidden className="size-4" />} {k}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        )}
      </DropdownMenu>
    </div>
  );
}
