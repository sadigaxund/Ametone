import { useEffect, useRef, type CSSProperties } from "react";
import { Heart, Search } from "lucide-react";
import { Button, Input, Tooltip } from "my-you-eye";
import { useRoute } from "@/app/router";
import { toastInfo } from "@/app/toast";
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

/** Search, Filter, Sort, Direction and Favorites in one row; filter chips with "Clear all" and the count in a second, only while there are chips.
 *  On a phone search takes a row of its own. */
export function LibraryToolbar({ items, v, playlistOrder, orderLabel = "Playlist Order", guest, heartLabel, heartOff }: Props) {
  const heartText = heartOff ?? heartLabel ?? (guest ? "Show only tracks you hearted" : "Show favorites only");
  const { go, rest } = useRoute();
  const onFavRoute = rest[0] === "favorites";
  // The heart pressed: how many are left comes as a toast, so the list stays where it is.
  const pressed = useRef(false);
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    if (v.favOnly) toastInfo(`${v.visible.length} of ${v.baseCount} tracks shown`);
  }, [v.favOnly, v.visible.length, v.baseCount]);
  const ui = useListUi();
  const canEdit = useCanEdit();
  const sortOptions = playlistOrder ? [{ value: PLAYLIST_ORDER, label: orderLabel }, ...SORT_OPTIONS] : SORT_OPTIONS;
  const favOn = v.favOnly;
  const found = ui.search ? `${v.visible.length} of ${v.baseCount}` : null; // left of the field's × (app.css)

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div data-search-count={found ?? undefined} style={found ? ({ "--count-w": `${found.length}ch` } as CSSProperties) : undefined} className="relative w-full min-w-0 sm:w-auto sm:min-w-48 sm:flex-1">
          <Input
            size="sm"
            type="search" enterKeyHint="search"
            aria-label={guest ? "Search this list" : "Search the library"}
            placeholder={guest ? "Search this list" : "Search your library"}
            leading={<Search aria-hidden className="relative z-[1] size-4" />}
            value={ui.search}
            onChange={(e) => ui.patchList({ search: e.target.value })}
          />
          {found && <span aria-hidden data-count="" className="pointer-events-none absolute inset-y-0 z-[1] flex items-center text-xs tabular-nums text-muted">{found}</span>}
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
                  pressed.current = on && !onFavRoute;
                  ui.patchList({ favOnly: on && !onFavRoute });
                }}
              >
                <Heart aria-hidden className={favOn ? "fill-current" : undefined} />
              </Button>
            </span>
          </Tooltip>
        </div>
      </div>
      <FilterChips quiet={!!found} phone={v.phoneList} missing={v.missingOnly} count={v.hiding ? `${v.visible.length} of ${v.baseCount} shown` : null} />
    </div>
  );
}
