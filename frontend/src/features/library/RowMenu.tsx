import { HeldMark } from "./HeldMark";
import { SquareCheck, Link2, Ellipsis, EllipsisVertical, ListEnd, ListPlus, ListStart, Heart, Plus } from "lucide-react";
import type { ReactNode } from "react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
  DropdownSubmenu, DropdownSubmenuContent, DropdownSubmenuTrigger,
} from "my-you-eye";
import type { LibraryItem, PlaylistSummary } from "@/api";
import { enqueue, playNext } from "@/features/player";
import { MissingNote } from "./Missing";
import { MenuButton, useSheetMenus } from "./MenuSheet";
import { trackSheet } from "./trackSheet";
import { toggleFav } from "./trackActions";
import { useTrackMenu, type AddToModel, type MenuAction } from "./trackMenuModel";
import type { AddToEntry } from "./AddToSheet";
import { marked, useHolding } from "./holding";
import { askNewPlaylist } from "./NewPlaylistName";

interface Props {
  item: LibraryItem;
  /** Manual playlists offered under "Add to playlist". */
  manualPlaylists: PlaylistSummary[];
  /** Set inside a manual playlist: the menu offers "Remove from playlist" instead of "Delete". */
  inPlaylistId: string | null;
  /** Controlled open state, so a right-click or long press on the row can open the same menu. */
  open?: boolean;
  /** Where a right-click was: the menu opens there instead of at the ⋮. */
  at?: { x: number; y: number } | null;
  onOpenChange?: (open: boolean) => void;
  /** Starts selecting several tracks with this one picked. */
  onPick?: () => void;
}

/** A track's ⋮ menu: a dropdown on a computer, a sheet on a phone (LIB-56), also from a long press or a
 *  right-click. */
export function RowMenu({ item, manualPlaylists, inPlaylistId, open, at, onOpenChange, onPick }: Props) {
  const model = useTrackMenu(item, manualPlaylists, inPlaylistId);
  const { name, addTo, rest, danger, missing } = model;
  const phone = useSheetMenus();
  const rare = rest.filter((a) => a.more), more = rare.length > 1 ? rare : [];
  const entry = (a: MenuAction) => <DropdownMenuItem key={a.label} disabled={a.disabled} onSelect={a.onSelect}>{a.icon} {a.label}</DropdownMenuItem>;
  const items = (
    <>
      {missing && <div className="w-72 max-w-full px-2 pb-2 pt-1"><MissingNote item={item} /></div>}
      {onPick && !missing && <><DropdownMenuItem onSelect={onPick}><SquareCheck aria-hidden /> Select</DropdownMenuItem><DropdownMenuSeparator /></>}
      {!missing && <><DropdownMenuItem onSelect={() => playNext(item)}><ListStart aria-hidden /> Play Next</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => enqueue(item)}><ListEnd aria-hidden /> Add to Queue</DropdownMenuItem>
      <DropdownMenuSeparator />
      {!item.unresolved && <DropdownMenuItem onSelect={() => void toggleFav(item)}>
        <Heart aria-hidden className={item.favorite ? "fill-current" : undefined} />
        {item.favorite ? "Unfavorite" : "Favorite"}
      </DropdownMenuItem>}</>}
      {addTo && (
        <DropdownSubmenu>
          <DropdownSubmenuTrigger><ListPlus aria-hidden /> {addTo.label}</DropdownSubmenuTrigger>
          <DropdownSubmenuContent>
            <AddToEntries addTo={addTo} />
          </DropdownSubmenuContent>
        </DropdownSubmenu>
      )}
      {!missing && (addTo || !item.unresolved) && rest.length > 0 && <DropdownMenuSeparator />}
      {rest.filter((a) => !more.includes(a)).map(entry)}
      {more.length > 0 && (
        <DropdownSubmenu>
          <DropdownSubmenuTrigger><Ellipsis aria-hidden /> More</DropdownSubmenuTrigger>
          <DropdownSubmenuContent>{more.map(entry)}</DropdownSubmenuContent>
        </DropdownSubmenu>
      )}
      {danger && <>{!missing && <DropdownMenuSeparator />}<DropdownMenuItem destructive onSelect={danger.onSelect}>{danger.icon} {danger.label}</DropdownMenuItem></>}
    </>
  );
  return (
    <>
      <MenuButton
        open={open === undefined ? undefined : open && (phone || !at)} onOpenChange={onOpenChange} sheet={() => trackSheet(item, model, onPick)} tip="More"
        trigger={<Button variant="ghost" size="icon-sm" aria-label={`More actions for ${name}`}><EllipsisVertical aria-hidden /></Button>}
      >
        {items}
      </MenuButton>
      {open && at && !phone && (
        <DropdownMenu open onOpenChange={onOpenChange}>
          <DropdownMenuTrigger asChild>
            <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: at.x, top: at.y }} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">{items}</DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}

/** The submenu's entries, mounted when it opens: the playlists that hold the track say so, like the Shared lists. */
export function AddToEntries({ addTo }: { addTo: AddToModel }) {
  const held = useHolding(addTo.holdKey, true);
  const entry = (e: AddToEntry, icon?: ReactNode) => (
    <DropdownMenuItem key={e.key} disabled={!!e.note} onSelect={e.onSelect}>
      {icon} {e.label}
      {e.note && <HeldMark note={e.note} />}
    </DropdownMenuItem>
  );
  return (
    <>
      <DropdownMenuItem onSelect={() => askNewPlaylist("New Playlist", addTo.onCreate)}><Plus aria-hidden /> New Playlist</DropdownMenuItem>
      {(addTo.playlists.length > 0 || addTo.shared.length > 0) && <DropdownMenuSeparator />}
      {addTo.playlists.map((p) => entry(marked(p, held)))}
      {addTo.shared.length > 0 && addTo.playlists.length > 0 && <DropdownMenuSeparator />}
      {addTo.shared.map((s) => entry(s, <Link2 aria-hidden />))}
    </>
  );
}
