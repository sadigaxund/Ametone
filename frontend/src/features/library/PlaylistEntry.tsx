import { keepTooltipShut } from "@/app/keepTooltipShut";
import { ArrowDownToLine, EllipsisVertical, ListMusic, Pencil, Trash2 } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Tooltip, MediaRow, SortableHandle, type SortableHandleProps } from "my-you-eye";
import { playlistCoverUrl, type PlaylistSummary } from "@/api";
import { toggleKeep, useIsKept, useKeepAvailable } from "@/features/offline/keep";
import { useState } from "react";
import { useLongPress } from "./useLongPress";
import { RowLink, stopRow } from "./RowLink";

interface Props {
  playlist: PlaylistSummary;
  count: number;
  active: boolean;
  handleProps: SortableHandleProps;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * Sidebar playlist: cover thumb, name, count and an edit/delete menu (mock R1). The whole row drags to reorder (the
 * list's `dragFrom="row"`); a click still opens it. The grip handle is for keyboard users only (the list hides it
 * until focused), so the count lines up with the fixed rows' counts. No text selection or callout on a long press.
 */
export function PlaylistEntry({ playlist: p, count, active, handleProps, onOpen, onEdit, onDelete }: Props) {
  const canKeep = useKeepAvailable();
  const kept = useIsKept("playlist", p.id);
  const [menu, setMenu] = useState(false);
  const hold = useLongPress(() => setMenu(true));
  return (
    <div onContextMenu={(e) => { e.preventDefault(); setMenu(true); }} {...hold}>
    <RowLink label={p.name} active={active} onOpen={onOpen}>
      <MediaRow
        className="min-w-0"
        size="sm"
        title={p.name}
        subtitle={p.kind === "dynamic" ? "Dynamic" : undefined}
        cover={p.has_cover ? playlistCoverUrl(p.id, p.updated_at, 96) : null}
        fallbackIcon={<ListMusic aria-hidden />}
        meta={count}
        active={active}
        actions={
          <span data-no-row-drag className="flex items-center" onClick={stopRow} onKeyDown={stopRow}>
            <SortableHandle handleProps={handleProps} />
            <DropdownMenu open={menu} onOpenChange={setMenu}>
              <Tooltip content="Playlist actions">
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Actions for playlist ${p.name}`}>
                    <EllipsisVertical aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
              </Tooltip>
              <DropdownMenuContent onCloseAutoFocus={keepTooltipShut} align="end">
                <DropdownMenuItem onSelect={onEdit}><Pencil aria-hidden /> Edit Playlist</DropdownMenuItem>
                {canKeep && (
                  <DropdownMenuItem onSelect={() => void toggleKeep({ kind: "playlist", key: p.id, name: p.name })}>
                    <ArrowDownToLine aria-hidden /> {kept ? "Stop Keeping Offline" : "Keep Offline"}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem destructive onSelect={onDelete}><Trash2 aria-hidden /> Delete Playlist</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        }
      />
    </RowLink>
    </div>
  );
}
