import { EllipsisVertical, ListMusic, Pencil, Trash2 } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Tooltip, MediaRow, SortableHandle, type SortableHandleProps } from "my-you-eye";
import { playlistCoverUrl, type PlaylistSummary } from "@/api";
import { useRowDrag } from "./useRowDrag";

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
 * Sidebar playlist: cover thumb, name, count and an edit/delete menu (mock R1). The whole row drags to reorder:
 * mouse press-and-move, touch hold-then-move; a click still opens it. The grip handle stays for keyboard users only
 * (visually hidden until focused), so the count lines up with the fixed rows' counts.
 */
export function PlaylistEntry({ playlist: p, count, active, handleProps, onOpen, onEdit, onDelete }: Props) {
  const drag = useRowDrag(handleProps);
  return (
    <div {...drag} className="min-w-0 select-none [-webkit-touch-callout:none]">
      <MediaRow
        className="min-w-0"
        size="sm"
        title={p.name}
        subtitle={p.kind === "dynamic" ? "Dynamic" : undefined}
        cover={p.has_cover ? playlistCoverUrl(p.id, p.updated_at) : null}
        fallbackIcon={<ListMusic aria-hidden />}
        meta={count}
        active={active}
        onSelect={onOpen}
        actions={
          <span data-no-row-drag className="flex items-center">
            <SortableHandle handleProps={handleProps} className="sr-only focus-visible:not-sr-only" />
            <DropdownMenu>
              <Tooltip content="Playlist actions">
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Actions for playlist ${p.name}`}>
                    <EllipsisVertical aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
              </Tooltip>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={onEdit}><Pencil aria-hidden /> Edit playlist</DropdownMenuItem>
                <DropdownMenuItem destructive onSelect={onDelete}><Trash2 aria-hidden /> Delete playlist</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        }
      />
    </div>
  );
}
