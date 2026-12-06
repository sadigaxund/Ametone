import { ArrowDownWideNarrow, ArrowUpDown, ArrowUpNarrowWide } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { GroupedPicker } from "@/components/local/GroupedPicker";
import { useLibraryUi } from "@/stores/libraryUi";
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

/**
 * Sort as two controls (mock T2): the field picker (search, built-ins, custom tags folded) and a direction button.
 * The field label is centred on its button; the sort icon keeps the left edge.
 */
export function SortControls({ field, options, items }: Props) {
  const ui = useLibraryUi();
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
        {/* Icon pinned left, label centred: iconPlacement="edge" truncates sooner (sadigaxund/my-you-eye#132). */}
        <Button variant="secondary" size="sm" className="relative w-full min-w-0" aria-label={`Sort by ${label}`}>
          <span className="absolute left-3 flex"><ArrowUpDown aria-hidden /></span>
          {/* Optical centring: the box is trimmed to the capitals (labels without descenders read high otherwise); the equal
              padding gives ascenders and descenders room inside truncate's clip. */}
          <span className="min-w-0 truncate px-5 py-1 [text-box:trim-both_cap_alphabetic]">{label}</span>
        </Button>
      </GroupedPicker>
      {!locked && (
        <Tooltip content={`${words} (tap for ${flipped.toLowerCase()})`}>
          <Button
            variant="secondary"
            size="sm"
            aria-label={`Order: ${words}`}
            onClick={() => ui.patch({ sortDir: ui.sortDir < 0 ? 1 : -1 })}
          >
            <Dir aria-hidden />
          </Button>
        </Tooltip>
      )}
    </>
  );
}
