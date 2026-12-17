import { ArrowDownWideNarrow, ArrowUpDown, ArrowUpNarrowWide } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { GroupedPicker } from "@/components/local/GroupedPicker";
import { useListUi } from "@/stores/libraryUi";
import type { LibraryItem } from "@/api";
import { fieldGroups, fieldLabel, isNumericField, NUMERIC_SORT, PLAYLIST_ORDER } from "./filter";

interface Props {
  field: string;
  /** Built-in sort fields (plus "Playlist order" inside a manual playlist); custom tags are added from `items`. */
  options: { value: string; label: string }[];
  items: LibraryItem[];
}

/** What each direction means for a field, in words ("Newest first", "A–Z"). */
function dirWords(field: string, dir: 1 | -1, numeric: boolean): string {
  if (field === "created_at" || field === "updated_at" || field === "last_played") return dir < 0 ? "Newest first" : "Oldest first";
  if (numeric) return dir < 0 ? "High to low" : "Low to high";
  return dir < 0 ? "Z to A" : "A to Z";
}

/** Sort as two controls: the field picker (search, built-ins, custom tags folded) and a direction button. */
export function SortControls({ field, options, items }: Props) {
  const ui = useListUi();
  const locked = field === PLAYLIST_ORDER; // manual order has no direction
  const label = options.find((o) => o.value === field)?.label ?? fieldLabel(field);
  const Dir = ui.sortDir < 0 ? ArrowDownWideNarrow : ArrowUpNarrowWide;
  const builtIn = options.some((o) => o.value === field);
  const numeric = NUMERIC_SORT.has(field) || (!builtIn && field !== "last_played" && isNumericField(items, field));
  const words = dirWords(field, ui.sortDir, numeric);
  const flipped = dirWords(field, ui.sortDir < 0 ? 1 : -1, numeric);
  return (
    <>
      <GroupedPicker
        groups={fieldGroups(options, items, true)}
        value={field}
        onValueChange={(sortField) => ui.patch({ sortField })}
        searchPlaceholder="Find a field…"
        searchLabel="Sort by"
      >
        <Button variant="secondary" size="sm" icon={<ArrowUpDown aria-hidden />} iconPlacement="edge" className="w-full min-w-0" aria-label={`Sort by ${label}`}>
          {label}
        </Button>
      </GroupedPicker>
      {/* Greyed, not hidden, where the order has no direction (VIS-08); the span lets its tooltip show. */}
      <Tooltip content={locked ? "Playlist Order has no direction" : words}>
        <span className="inline-flex">
          <Button
            variant="secondary"
            size="sm"
            disabled={locked}
            aria-label={locked ? "Playlist Order has no direction" : `Order: ${words}, press for ${flipped.toLowerCase()}`}
            onClick={() => ui.patch({ sortDir: ui.sortDir < 0 ? 1 : -1 })}
          >
            <Dir aria-hidden />
          </Button>
        </span>
      </Tooltip>
    </>
  );
}
