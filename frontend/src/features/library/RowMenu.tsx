import { SquareCheck, Link2, EllipsisVertical, ListEnd, ListPlus, ListStart, Heart } from "lucide-react";
import { useEffect } from "react";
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
import { useTrackMenu } from "./trackMenuModel";

interface Props {
  item: LibraryItem;
  /** Manual playlists offered under "Add to playlist". */
  manualPlaylists: PlaylistSummary[];
  /** Set inside a manual playlist: the menu offers "Remove from playlist" instead of "Delete". */
  inPlaylistId: string | null;
  /** Controlled open state, so a right-click or long press on the row can open the same menu. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Starts selecting several tracks with this one picked (owner 2026-12-10). */
  onPick?: () => void;
}

/**
 * Per-track kebab menu (legacy `openRowMenu`; no Play, the row click already plays). A computer gets the dropdown; a
 * phone gets the sheet from the bottom (`TrackSheet`, LIB-52) from the ⋮, a long press or a right-click.
 */
export function RowMenu({ item, manualPlaylists, inPlaylistId, open, onOpenChange, onPick }: Props) {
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
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <Tooltip content="More"><DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger></Tooltip>
      <DropdownMenuContent align="end">
        {missing && <div className="w-72 max-w-full px-2 pb-2 pt-1"><MissingNote item={item} /></div>}
        {onPick && !missing && <DropdownMenuItem onSelect={onPick}><SquareCheck aria-hidden /> Select</DropdownMenuItem>}
        {!missing && <><DropdownMenuItem onSelect={() => playNext(item)}><ListStart aria-hidden /> Play Next</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => enqueue(item)}><ListEnd aria-hidden /> Add to Queue</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void toggleFav(item)}>
          <Heart aria-hidden className={item.favorite ? "fill-current" : undefined} />
          {item.favorite ? "Unfavorite" : "Favorite"}
        </DropdownMenuItem></>}
        {addTo && (
          <DropdownSubmenu>
            <DropdownSubmenuTrigger><ListPlus aria-hidden /> {addTo.label}</DropdownSubmenuTrigger>
            <DropdownSubmenuContent>
              {addTo.playlists.length === 0 && addTo.shared.length === 0 && <DropdownMenuItem disabled>No playlists yet</DropdownMenuItem>}
              {addTo.playlists.map((p) => <DropdownMenuItem key={p.key} onSelect={p.onSelect}>{p.label}</DropdownMenuItem>)}
              {addTo.shared.length > 0 && addTo.playlists.length > 0 && <DropdownMenuSeparator />}
              {addTo.shared.map((s) => (
                <DropdownMenuItem key={s.key} disabled={!!s.note} onSelect={s.onSelect}><Link2 aria-hidden /> {s.label}</DropdownMenuItem>
              ))}
            </DropdownSubmenuContent>
          </DropdownSubmenu>
        )}
        {rest.map((a) => <DropdownMenuItem key={a.label} disabled={a.disabled} onSelect={a.onSelect}>{a.icon} {a.label}</DropdownMenuItem>)}
        {danger && <>{!missing && <DropdownMenuSeparator />}<DropdownMenuItem destructive onSelect={danger.onSelect}>{danger.icon} {danger.label}</DropdownMenuItem></>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
