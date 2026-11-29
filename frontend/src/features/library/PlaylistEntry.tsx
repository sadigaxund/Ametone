import { EllipsisVertical, ListMusic, Pencil, Trash2 } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Tooltip, MediaRow, SortableHandle, type SortableHandleProps } from "my-you-eye";
import { playlistCoverUrl, type PlaylistSummary } from "@/api";

interface Props {
  playlist: PlaylistSummary;
  count: number;
  active: boolean;
  handleProps: SortableHandleProps;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** Sidebar playlist: cover thumb, name, count, drag handle and an edit/delete menu (the handle sits right so icons align with the fixed rows). */
export function PlaylistEntry({ playlist: p, count, active, handleProps, onOpen, onEdit, onDelete }: Props) {
  return (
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
          <>
          <SortableHandle handleProps={handleProps} />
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
          </>
        }
      />
  );
}
