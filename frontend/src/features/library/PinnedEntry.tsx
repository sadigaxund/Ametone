import { keepTooltipShut } from "@/app/keepTooltipShut";
import { EllipsisVertical, Music, PinOff, User } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, MediaRow, SortableHandle, Tooltip, type SortableHandleProps } from "my-you-eye";
import type { LibraryItem, Pin } from "@/api";
import { itemsForFacet, kindLabel } from "./browse/facets";
// kindLabel names the group in the row's tooltip; the row itself is one line, like a playlist.
import { useFacetCovers } from "./browse/useFacetCovers";
import { togglePin } from "./pins";
import { useState } from "react";
import { useLongPress } from "./useLongPress";
import { RowLink, stopRow } from "./RowLink";

interface Props {
  pin: Pin;
  items: LibraryItem[];
  active: boolean;
  handleProps: SortableHandleProps;
  onOpen: () => void;
}

/**
 * A pinned Browse group in the sidebar: the group's cover in the same 32 px box as playlists (round for an artist),
 * its name and track count, and a ⋮ menu with Unpin. The whole row drags to reorder, like playlists.
 */
export function PinnedEntry({ pin, items, active, handleProps, onOpen }: Props) {
  const { cover } = useFacetCovers();
  const tracks = itemsForFacet(items, pin.field, pin.value);
  const first = tracks[0];
  const artist = pin.field === "artist";
  const [menu, setMenu] = useState(false);
  const hold = useLongPress(() => setMenu(true));
  return (
    <div onContextMenu={(e) => { e.preventDefault(); setMenu(true); }} {...hold}>
    <RowLink label={pin.value} active={active} onOpen={onOpen}>
      <MediaRow
        className="min-w-0"
        size="sm"
        title={pin.value}
        cover={first ? cover(pin.field, { value: pin.value, coverId: first.id, updated: first.updated_at }) : null}
        coverShape={artist ? "circle" : "square"}
        fallbackIcon={artist ? <User aria-hidden /> : <Music aria-hidden />}
        meta={tracks.length}
        hint={`${kindLabel(pin.field)}: ${pin.value}`}
        active={active}
        actions={
          <span data-no-row-drag className="flex items-center" onClick={stopRow} onKeyDown={stopRow}>
            <SortableHandle handleProps={handleProps} />
            <DropdownMenu open={menu} onOpenChange={setMenu}>
              <Tooltip content="Pinned group actions">
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${pin.value}`}>
                    <EllipsisVertical aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
              </Tooltip>
              <DropdownMenuContent onCloseAutoFocus={keepTooltipShut} align="end">
                <DropdownMenuItem onSelect={() => togglePin(pin)}><PinOff aria-hidden /> Unpin from Sidebar</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        }
      />
    </RowLink>
    </div>
  );
}
