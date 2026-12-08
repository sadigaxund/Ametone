import { ArrowDownToLine, CheckCheck, EllipsisVertical, FileText, Heart, ListChecks, ListEnd, ListMinus, ListPlus, ListStart, SquareCheckBig, Trash2, X } from "lucide-react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip,
} from "my-you-eye";
import type { LibraryItem } from "@/api";
import { keepTooltipShut } from "@/app/keepTooltipShut";
import { useCanEdit } from "@/app/configStore";
import { useKeepAvailable } from "@/features/offline/keep";
import { useMediaQuery } from "@/util/useMediaQuery";
import { clearSelection, selectAll, useSelection } from "@/stores/selection";
import { openAddTo } from "../AddToSheet";
import {
  selAddAsTheyAre, selAddToPlaylist, selEnqueue, selFavorite, selFillFromNames, selKeepOffline, selNewPlaylist, selPlayNext, selRemoveFromPlaylist, selReview, selTrash,
} from "./selectActions";
import { selRemoveFromShare } from "./otherActions";
import { PhoneSelectionBar, TrashSelectionBar, useEscClears } from "./OtherBars";

// Built from Buttons until the library has a selection bar. Upstream: sadigaxund/my-you-eye#175

/** An icon button in the bar, with its name as a tooltip. */
function Icon({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip content={label}>
      <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick}>{children}</Button>
    </Tooltip>
  );
}

/**
 * The top bar while tracks are selected (mock S1, owner 2026-12-08): × and the count, the main actions as icons (Play
 * Next, Add to Queue, Add To), the rest under ⋮. Esc ends the selection, as × does.
 */
export function SelectionBar() {
  const kind = useSelection((s) => s.ctx?.kind);
  useEscClears();
  return kind === "trash" ? <TrashSelectionBar /> : kind === "phone" ? <PhoneSelectionBar /> : <TracksBar />;
}

function TracksBar() {
  const items = useSelection((s) => s.items) as LibraryItem[];
  const ctx = useSelection((s) => s.ctx);
  const canEdit = useCanEdit();
  const canKeep = useKeepAvailable();
  const phone = useMediaQuery("(max-width: 40rem)");
  const playlists = ctx?.manualPlaylists ?? [];
  const allFav = items.length > 0 && items.every((t) => t.favorite);
  const unresolved = ctx?.kind === "unresolved";
  const addTo = () => openAddTo({
    title: `Add ${items.length} Track${items.length === 1 ? "" : "s"} To`,
    playlists: playlists.map((p) => ({ key: p.id, label: p.name, onSelect: () => void selAddToPlaylist(p.id, p.name) })),
    shared: [],
    onCreate: (name) => selNewPlaylist(name),
  });
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2" role="toolbar" aria-label="Selected tracks">
      <Icon label="Clear Selection" onClick={clearSelection}><X aria-hidden /></Icon>
      <span className="min-w-0 flex-1 truncate font-semibold" aria-live="polite">{items.length} Selected</span>
      {unresolved ? (
        // Unresolved (mock I4): the same bar, its own actions.
        <>
          <Icon label="Add as They Are" onClick={() => void selAddAsTheyAre()}><CheckCheck aria-hidden /></Icon>
          <Icon label="Review One by One" onClick={selReview}><ListChecks aria-hidden /></Icon>
          <Icon label="Fill In From File Names" onClick={() => void selFillFromNames()}><FileText aria-hidden /></Icon>
        </>
      ) : (<>
      <Icon label="Play Next" onClick={selPlayNext}><ListStart aria-hidden /></Icon>
      <Icon label="Add to Queue" onClick={selEnqueue}><ListEnd aria-hidden /></Icon>
      {phone ? (
        <Icon label="Add To" onClick={addTo}><ListPlus aria-hidden /></Icon>
      ) : (
        <DropdownMenu>
          <Tooltip content="Add To">
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Add To"><ListPlus aria-hidden /></Button>
            </DropdownMenuTrigger>
          </Tooltip>
          <DropdownMenuContent onCloseAutoFocus={keepTooltipShut} align="end">
            <DropdownMenuItem onSelect={addTo}><ListPlus aria-hidden /> New Playlist</DropdownMenuItem>
            {playlists.length > 0 && <DropdownMenuSeparator />}
            {playlists.map((p) => (
              <DropdownMenuItem key={p.id} onSelect={() => void selAddToPlaylist(p.id, p.name)}>{p.name}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      </>)}
      <DropdownMenu>
        <Tooltip content="More">
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="More actions for the selected tracks"><EllipsisVertical aria-hidden /></Button>
          </DropdownMenuTrigger>
        </Tooltip>
        <DropdownMenuContent onCloseAutoFocus={keepTooltipShut} align="end">
          {ctx && items.length < ctx.list.length && <DropdownMenuItem onSelect={selectAll}><SquareCheckBig aria-hidden /> Select All</DropdownMenuItem>}
          {!unresolved && (
            <DropdownMenuItem onSelect={() => void selFavorite()}>
              <Heart aria-hidden className={allFav ? "fill-current" : undefined} /> {allFav ? "Unfavorite" : "Favorite"}
            </DropdownMenuItem>
          )}
          {canKeep && !unresolved && <DropdownMenuItem onSelect={selKeepOffline}><ArrowDownToLine aria-hidden /> Keep Offline</DropdownMenuItem>}
          {(ctx?.inPlaylistId || ctx?.shareToken || canEdit) && <DropdownMenuSeparator />}
          {ctx?.shareToken ? (
            <DropdownMenuItem destructive onSelect={() => void selRemoveFromShare(ctx.shareToken!)}><ListMinus aria-hidden /> Remove from This Shared List</DropdownMenuItem>
          ) : ctx?.inPlaylistId ? (
            <DropdownMenuItem destructive onSelect={() => void selRemoveFromPlaylist(ctx.inPlaylistId!)}><ListMinus aria-hidden /> Remove from Playlist</DropdownMenuItem>
          ) : canEdit && (
            <DropdownMenuItem destructive onSelect={() => void selTrash()}><Trash2 aria-hidden /> Move to Trash</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
