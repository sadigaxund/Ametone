import { Heart, Search } from "lucide-react";
import { Button, Input, Tooltip } from "my-you-eye";
import { useRoute } from "@/app/router";
import { useCanEdit } from "@/app/configStore";
import { useListUi } from "@/stores/libraryUi";
import { FilterChips } from "./FilterChips";
import { FilterPopover } from "./FilterPopover";
import { PLAYLIST_ORDER, SORT_OPTIONS } from "./filter";
import { paths } from "./route";
import { SortControls } from "./SortMenu";
import type { Visible } from "./useVisible";
import type { LibraryItem } from "@/api";

interface Props {
  items: LibraryItem[];
  v: Visible;
  /** Offer "Playlist Order" in the sort menu: a manual playlist, or a dynamic one with a saved sort. */
  playlistOrder: boolean;
  /** The name of the list's own order (default "Playlist Order"). */
  orderLabel?: string;
  /** A guest on a Shared list: no Batch Edit; the heart shows the tracks this guest hearted. */
  guest?: boolean;
  /** What the heart button shows instead of Favorites (a Shared list: the hearts given on that link). */
  heartLabel?: string;
  /** The heart does not apply here: shown greyed, this says why (VIS-08). */
  heartOff?: string;
}

/** Search, Filter, Sort, Direction and Favorites in one row; filter chips, "Clear all" and the count in a second.
 *  On a phone search takes a row of its own. */
export function LibraryToolbar({ items, v, playlistOrder, orderLabel = "Playlist Order", guest, heartLabel, heartOff }: Props) {
  const heartText = heartOff ?? heartLabel ?? (guest ? "Show only tracks you hearted" : "Show favorites only");
  const { go, rest } = useRoute();
  const onFavRoute = rest[0] === "favorites";
  const ui = useListUi();
  const canEdit = useCanEdit();
  const sortOptions = playlistOrder ? [{ value: PLAYLIST_ORDER, label: orderLabel }, ...SORT_OPTIONS] : SORT_OPTIONS;
  const favOn = v.favOnly;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="w-full min-w-0 sm:w-auto sm:min-w-48 sm:flex-1">
          <Input
            size="sm"
            type="search"
            aria-label={guest ? "Search this list" : "Search the library"}
            placeholder={guest ? "Search this list" : "Search your library"}
            leading={<Search aria-hidden className="relative z-[1] size-4" />}
            value={ui.search}
            onChange={(e) => ui.patch({ search: e.target.value })}
          />
        </div>
        {/* Filter · sort field (the only one with text; takes the spare width) · direction · favorites. */}
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <FilterPopover items={items} phone={v.phoneList} onBatchEdit={guest || !canEdit ? undefined : () => ui.patch({ batchOpen: true })} />
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:w-44 sm:flex-none">
            <SortControls field={v.sortField} options={sortOptions} items={items} />
          </div>
          <Tooltip content={heartText}>
            <span className="inline-flex">
              <Button
                size="sm"
                disabled={!!heartOff}
                pressed={favOn && !heartOff}
                variant="secondary"
                pressedVariant="primary"
                aria-label={heartText}
                onPressedChange={(on) => {
                  if (!on && onFavRoute) go(paths.all);
                  ui.patch({ favOnly: on && !onFavRoute });
                }}
              >
                <Heart aria-hidden className={favOn ? "fill-current" : undefined} />
              </Button>
            </span>
          </Tooltip>
        </div>
      </div>
      {/* The count shows only while something hides tracks; the sidebar already shows each source's total. */}
      <FilterChips phone={v.phoneList} missing={v.missingOnly} count={v.hiding ? `${v.visible.length} of ${v.baseCount} shown` : null} />
    </div>
  );
}
