import { SquareCheck, ArrowDownToLine, Link2, EllipsisVertical, FileDown, FolderDown, ListEnd, ListPlus, ListStart, Pencil, Share2, Trash2, Heart, ListMinus, CloudUpload } from "lucide-react";
import { canSaveToFolder, notInFolder, saveToFolder } from "./saveToFolder";
import { openShare } from "@/features/share/ShareDialog";
import { useShareAvailable } from "@/features/share/available";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
  DropdownSubmenu, DropdownSubmenuContent, DropdownSubmenuTrigger, Tooltip,
} from "my-you-eye";
import { trackTitle, type LibraryItem, type PlaylistSummary } from "@/api";
import { onServer, serverCopy, uploadPhone } from "./uploadPhone";
import { useRoute } from "@/app/router";
import { useCanEdit } from "@/app/configStore";
import { toggleKeep, useIsKept, useKeepAvailable } from "@/features/offline/keep";
import { enqueue, playNext } from "@/features/player";
import { trackKey } from "./filter";
import { paths } from "./route";
import { useShareLinks, useLinkAction } from "@/features/share/links";
import { createPlaylist, editShare } from "@/api";
import { useMediaQuery } from "@/util/useMediaQuery";
import { openAddTo } from "./AddToSheet";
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
  /** Starts selecting several tracks with this one picked (owner 2026-12-10). */
  onPick?: () => void;
}

/** Per-track kebab menu (legacy `openRowMenu`; no Play, the row click already plays). */
export function RowMenu({ item, manualPlaylists, inPlaylistId, open, onOpenChange, onPick }: Props) {
  const { go } = useRoute();
  const canEdit = useCanEdit();
  const name = trackTitle(item);
  const canKeep = useKeepAvailable();
  const kept = useIsKept("track", trackKey(item));
  const canShare = useShareAvailable();
  const shared = useShareLinks();
  const run = useLinkAction();
  const key = trackKey(item);
  // A phone track beside the server's library (docs/plan.md 9c, 15.4b): everything works; what needs the server
  // (playlists, Shared lists, sharing) uploads it first, in the same tap.
  const phoneRow = item.id < 0;
  const inFolder = !phoneRow && notInFolder([item]).length === 0;
  const uploaded = phoneRow && onServer(key);
  const viaServer = (fn: (it: LibraryItem) => unknown) => () =>
    void (phoneRow ? serverCopy(key, -item.id) : Promise.resolve(item)).then((it) => it && fn(it));
  const up = phoneRow && !uploaded ? "Upload and " : "";
  // A listener cannot put a phone track on the server, so it offers no list or share that needs one.
  const viaUpload = !phoneRow || uploaded || canEdit;
  const phone = useMediaQuery("(max-width: 40rem)");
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
        {onPick && <DropdownMenuItem onSelect={onPick}><SquareCheck aria-hidden /> Select</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => playNext(item)}><ListStart aria-hidden /> Play Next</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => enqueue(item)}><ListEnd aria-hidden /> Add to Queue</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void toggleFav(item)}>
          <Heart aria-hidden className={item.favorite ? "fill-current" : undefined} />
          {item.favorite ? "Unfavorite" : "Favorite"}
        </DropdownMenuItem>
        {viaUpload && phone && (
          // A phone: a sheet instead of a submenu beside the menu, which ran off the screen (mock A, owner 2026-12-08).
          <DropdownMenuItem onSelect={() => openAddTo({
            title: `Add “${name}” To`, sub: up ? "Uploads it first" : undefined,
            playlists: manualPlaylists.map((p) => ({ key: p.id, label: p.name, onSelect: viaServer((it) => addItemToPlaylist(p.id, it)) })),
            shared: shared.map((s) => ({ key: s.token, label: s.title, note: s.track_ids.includes(key) ? "Already in it" : undefined, onSelect: viaServer((it) => run(() => editShare(s.token, { add: [trackKey(it)] }))) })),
            onCreate: async (pl) => {
              const it = phoneRow ? await serverCopy(key, -item.id) : item;
              if (!it) return;
              const p = await createPlaylist({ name: pl, kind: "manual" });
              await addItemToPlaylist(p.id, it);
            },
          })}>
            <ListPlus aria-hidden /> {up ? "Upload and Add To" : "Add To"}
          </DropdownMenuItem>
        )}
        {viaUpload && !phone && (
        <DropdownSubmenu>
          <DropdownSubmenuTrigger><ListPlus aria-hidden /> {up ? "Upload and Add To" : "Add To"}</DropdownSubmenuTrigger>
          <DropdownSubmenuContent>
            {manualPlaylists.length === 0 && shared.length === 0 && <DropdownMenuItem disabled>No playlists yet</DropdownMenuItem>}
            {manualPlaylists.map((p) => (
              <DropdownMenuItem key={p.id} onSelect={viaServer((it) => addItemToPlaylist(p.id, it))}>{p.name}</DropdownMenuItem>
            ))}
            {shared.length > 0 && manualPlaylists.length > 0 && <DropdownMenuSeparator />}
            {shared.map((s) => (
              <DropdownMenuItem key={s.token} disabled={s.track_ids.includes(key)} onSelect={viaServer((it) => run(() => editShare(s.token, { add: [trackKey(it)] })))}>
                <Link2 aria-hidden /> {s.title}
              </DropdownMenuItem>
            ))}
          </DropdownSubmenuContent>
        </DropdownSubmenu>
        )}
        {canShare && viaUpload && <DropdownMenuItem onSelect={viaServer((it) => openShare({ kind: "track", ref: trackKey(it), title: trackTitle(it) }))}><Share2 aria-hidden /> {up ? "Upload and Share" : "Share"}</DropdownMenuItem>}
        {(canEdit || phoneRow) && <DropdownMenuItem onSelect={() => go(paths.edit(item.id))}><Pencil aria-hidden /> Edit</DropdownMenuItem>}
        {phoneRow && canEdit && (
          <DropdownMenuItem disabled={uploaded} onSelect={() => void uploadPhone([-item.id])}>
            <CloudUpload aria-hidden /> {uploaded ? "On the Server" : "Upload to Server"}
          </DropdownMenuItem>
        )}
        {canKeep && !phoneRow && (
          <DropdownMenuItem onSelect={() => void toggleKeep({ kind: "track", key: trackKey(item), name })}>
            <ArrowDownToLine aria-hidden /> {kept ? "Stop Keeping Offline" : "Keep Offline"}
          </DropdownMenuItem>
        )}
        {!phoneRow && <DropdownMenuItem onSelect={() => downloadItem(item)}><FileDown aria-hidden /> Save File</DropdownMenuItem>}
        {!phoneRow && canSaveToFolder() && (
          <DropdownMenuItem disabled={inFolder} onSelect={() => void saveToFolder([item], `"${name}"`)}>
            <FolderDown aria-hidden /> {inFolder ? "In Your Music Folder" : "Save to Music Folder"}
          </DropdownMenuItem>
        )}
        {(phoneRow || inPlaylistId || canEdit) && <DropdownMenuSeparator />}
        {phoneRow ? (
          // The file on this phone (its Music Folder's own permission deletes it, docs/plan.md 9c).
          <DropdownMenuItem destructive onSelect={() => void deleteItem(item)}><Trash2 aria-hidden /> Delete from Phone</DropdownMenuItem>
        ) : inPlaylistId ? (
          <DropdownMenuItem destructive onSelect={() => void removeItemFromPlaylist(inPlaylistId, item)}>
            <ListMinus aria-hidden /> Remove from Playlist
          </DropdownMenuItem>
        ) : canEdit && (
          <DropdownMenuItem destructive onSelect={() => void deleteItem(item)}><Trash2 aria-hidden /> Delete</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
