import { HeldMark } from "./HeldMark";
import { SquareCheck, Link2, EllipsisVertical, ListEnd, ListPlus, ListStart, Heart, Plus } from "lucide-react";
import { Fragment, useEffect, type ReactNode } from "react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
  DropdownSubmenu, DropdownSubmenuContent, DropdownSubmenuTrigger, Tooltip,
} from "my-you-eye";
import type { LibraryItem, PlaylistSummary } from "@/api";
import { enqueue, playNext } from "@/features/player";
import { useMediaQuery } from "@/util/useMediaQuery";
import { MissingNote } from "./Missing";
import { openTrackSheet } from "./TrackSheet";
import { toggleFav } from "./trackActions";
import { useTrackMenu, type AddToModel } from "./trackMenuModel";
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

/** A track's ⋮ menu: a dropdown on a computer, a sheet on a phone (TrackSheet, LIB-52), also from a long press or a
 *  right-click. */
export function RowMenu({ item, manualPlaylists, inPlaylistId, open, at, onOpenChange, onPick }: Props) {
  const { name, addTo, rest, danger, missing } = useTrackMenu(item, manualPlaylists, inPlaylistId);
  const phone = useMediaQuery("(max-width: 40rem)");
  const sheet = () => openTrackSheet({ item, name, onPick, addTo, rest, danger, missing });
  // A long press or right-click sets `open`; on a phone that opens the sheet instead of the dropdown.
  useEffect(() => {
    if (phone && open) {
      sheet();
      onOpenChange?.(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, open]);
  const trigger = (
    <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${name}`} onClick={phone ? sheet : undefined}>
      <EllipsisVertical aria-hidden />
    </Button>
  );
  if (phone) return <Tooltip content="More">{trigger}</Tooltip>;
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
      {rest.map((a, i) => (
        <Fragment key={a.label}>
          <DropdownMenuItem disabled={a.disabled} onSelect={a.onSelect}>{a.icon} {a.label}</DropdownMenuItem>
          {a.endsGroup && i < rest.length - 1 && <DropdownMenuSeparator />}
        </Fragment>
      ))}
      {danger && <>{!missing && <DropdownMenuSeparator />}<DropdownMenuItem destructive onSelect={danger.onSelect}>{danger.icon} {danger.label}</DropdownMenuItem></>}
    </>
  );
  return (
    <>
      <DropdownMenu open={open === undefined ? undefined : open && !at} onOpenChange={onOpenChange}>
        <Tooltip content="More"><DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger></Tooltip>
        <DropdownMenuContent align="end">{items}</DropdownMenuContent>
      </DropdownMenu>
      {open && at && (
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
