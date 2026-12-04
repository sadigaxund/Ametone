import { ArrowDownToLine, Link2, EllipsisVertical, FileDown, ListEnd, ListPlus, ListStart, Pencil, Share2, Trash2, Heart, ListMinus } from "lucide-react";
import { openShare } from "@/features/share/ShareDialog";
import { useShareAvailable } from "@/features/share/available";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
  DropdownSubmenu, DropdownSubmenuContent, DropdownSubmenuTrigger, Tooltip,
} from "my-you-eye";
import { trackTitle, type LibraryItem, type PlaylistSummary } from "@/api";
import { useRoute } from "@/app/router";
import { toggleKeep, useIsKept, useKeepAvailable } from "@/features/offline/keep";
import { enqueue, playNext } from "@/features/player";
import { trackKey } from "./filter";
import { paths } from "./route";
import { useShareLinks, useLinkAction } from "@/features/share/links";
import { editShare } from "@/api";
import { addItemToPlaylist, deleteItem, downloadItem, removeItemFromPlaylist, toggleFav } from "./trackActions";

interface Props {
  item: LibraryItem;
  /** Manual playlists offered under "Add to playlist". */
  manualPlaylists: PlaylistSummary[];
  /** Set inside a manual playlist: the menu offers "Remove from playlist" instead of "Delete". */
  inPlaylistId: string | null;
  /** Controlled open state, so a right-click or long press on the row can open the same menu. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Per-track kebab menu (legacy `openRowMenu`; no Play, the row click already plays). */
export function RowMenu({ item, manualPlaylists, inPlaylistId, open, onOpenChange }: Props) {
  const { go } = useRoute();
  const name = trackTitle(item);
  const canKeep = useKeepAvailable();
  const kept = useIsKept("track", trackKey(item));
  const canShare = useShareAvailable();
  const shared = useShareLinks();
  const run = useLinkAction();
  const key = trackKey(item);
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <Tooltip content="More">
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${name}`}>
            <EllipsisVertical aria-hidden />
          </Button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => playNext(item)}><ListStart aria-hidden /> Play next</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => enqueue(item)}><ListEnd aria-hidden /> Add to queue</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void toggleFav(item)}>
          <Heart aria-hidden className={item.favorite ? "fill-current" : undefined} />
          {item.favorite ? "Unfavorite" : "Favorite"}
        </DropdownMenuItem>
        <DropdownSubmenu>
          {/* Layout gap the library omits on the trigger: see .dev/port/my-you-eye-notes.md (DropdownSubmenuTrigger). */}
          <DropdownSubmenuTrigger><ListPlus aria-hidden /> Add to…</DropdownSubmenuTrigger>
          <DropdownSubmenuContent>
            {manualPlaylists.length === 0 && shared.length === 0 && <DropdownMenuItem disabled>No playlists yet</DropdownMenuItem>}
            {manualPlaylists.map((p) => (
              <DropdownMenuItem key={p.id} onSelect={() => void addItemToPlaylist(p.id, item)}>{p.name}</DropdownMenuItem>
            ))}
            {shared.length > 0 && manualPlaylists.length > 0 && <DropdownMenuSeparator />}
            {shared.map((s) => (
              <DropdownMenuItem key={s.token} disabled={s.track_ids.includes(key)} onSelect={() => void run(() => editShare(s.token, { add: [key] }))}>
                <Link2 aria-hidden /> {s.title}
              </DropdownMenuItem>
            ))}
          </DropdownSubmenuContent>
        </DropdownSubmenu>
        {canShare && <DropdownMenuItem onSelect={() => openShare({ kind: "track", ref: trackKey(item), title: trackTitle(item) })}><Share2 aria-hidden /> Share…</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => go(paths.edit(item.id))}><Pencil aria-hidden /> Edit</DropdownMenuItem>
        {canKeep && (
          <DropdownMenuItem onSelect={() => void toggleKeep({ kind: "track", key: trackKey(item), name })}>
            <ArrowDownToLine aria-hidden /> {kept ? "Stop keeping offline" : "Keep offline"}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => downloadItem(item)}><FileDown aria-hidden /> Save file</DropdownMenuItem>
        <DropdownMenuSeparator />
        {inPlaylistId ? (
          <DropdownMenuItem destructive onSelect={() => void removeItemFromPlaylist(inPlaylistId, item)}>
            <ListMinus aria-hidden /> Remove from playlist
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem destructive onSelect={() => void deleteItem(item)}><Trash2 aria-hidden /> Delete</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
