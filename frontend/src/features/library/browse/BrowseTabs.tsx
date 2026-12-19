import { useState } from "react";
import { Plus } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuTrigger, ScrollArea, SegmentedControl,
} from "my-you-eye";
import type { LibraryItem } from "@/api";
import { toastError } from "@/app/toast";
import { useBrowsePins } from "@/stores/browsePins";
import { BROWSE_FIELDS, customKeys } from "./facets";

/** The "+" segment's value: never a field. */
const PIN = "\u0000pin";

interface Props {
  items: LibraryItem[];
  field: string;
  onField: (field: string) => void;
}

/** Albums / Artists / Genres / Years + pinned custom keys, and the "+" pin menu. */
export function BrowseTabs({ items, field, onField }: Props) {
  const { pins, toggle } = useBrowsePins();
  const [menu, setMenu] = useState(false);
  const options = [...BROWSE_FIELDS.map((f) => ({ value: f.field, label: f.label })), ...pins.map((k) => ({ value: k, label: k }))];
  // Keep stale pins listed so they can be unpinned.
  const keys = [...new Set([...customKeys(items), ...pins])];

  const unpin = (k: string) => {
    toggle(k);
    if (field === k) onField("album"); // the active tab was unpinned
  };

  // "+" is the last segment of the tab row itself: picking it opens the pin menu, anchored at the row's
  // end, and leaves the current tab selected.
  const pick = (v: string) => {
    if (v !== PIN) return onField(v);
    if (keys.length === 0) toastError("No custom keys in the library yet");
    else setMenu(true);
  };

  return (
    // One sideways scroller holds the tabs; with many pinned keys the "+" scrolls out of sight with them.
    <ScrollArea orientation="horizontal" fade className="flex min-w-0 items-center">
      {/* md = the height of the toolbar's sm Input/Buttons, so this row matches the search row. max-w-none: at its own
          width the tabs overflow into the scroller instead of truncating. */}
      <SegmentedControl size="md" className="max-w-none shrink-0 [&>label:last-child>span:last-child]:sr-only" aria-label="Group by" options={[...options, { value: PIN, label: "Choose Custom Tags", icon: <Plus /> }]} value={field} onValueChange={pick} />
      <DropdownMenu open={menu} onOpenChange={setMenu}>
        <DropdownMenuTrigger asChild>
          <span aria-hidden className="block h-9 w-0 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {keys.map((k) => (
            <DropdownMenuCheckboxItem key={k} checked={pins.includes(k)} onCheckedChange={() => (pins.includes(k) ? unpin(k) : toggle(k))}>
              {k}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </ScrollArea>
  );
}
