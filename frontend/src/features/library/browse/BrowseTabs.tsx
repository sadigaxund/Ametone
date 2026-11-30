import { Plus } from "lucide-react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuTrigger, SegmentedControl, Tooltip,
} from "my-you-eye";
import type { LibraryItem } from "@/api";
import { toastError } from "@/app/toast";
import { EdgeFade } from "@/components/local/EdgeFade";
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
    <div className="flex min-w-0 items-center gap-1">
      {/* md = the height of the toolbar's sm Input/Buttons, so this row matches the search row. Many pinned keys
          scroll sideways instead of wrapping. */}
      <EdgeFade>
        <SegmentedControl size="md" scrollable className="min-w-0" aria-label="Group by" options={options} value={field} onValueChange={onField} />
      </EdgeFade>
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
    </div>
  );
}
