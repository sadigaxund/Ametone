import { EllipsisVertical, ListMusic, Pencil, Trash2 } from "lucide-react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Tooltip,
} from "my-you-eye";
import { playlistCoverUrl, type PlaylistSummary } from "@/api";
import { MediaRow, SortableHandle, type SortableHandleProps } from "@/components/local";

interface Props {
  playlist: PlaylistSummary;
  count: number;
  active: boolean;
  handleProps: SortableHandleProps;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** Sidebar playlist: drag handle, cover thumb, name, count and an edit/delete menu. */
export function PlaylistEntry({ playlist: p, count, active, handleProps, onOpen, onEdit, onDelete }: Props) {
  return (
    <div className="flex min-w-0 items-center">
      <SortableHandle handleProps={handleProps} />
      <MediaRow
        className="min-w-0 flex-1"
        size="sm"
        title={p.name}
        subtitle={p.kind === "dynamic" ? "Dynamic" : undefined}
        cover={p.has_cover ? playlistCoverUrl(p.id, p.updated_at) : null}
        fallbackIcon={<ListMusic aria-hidden />}
        meta={count}
        active={active}
        onSelect={onOpen}
        actions={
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
        }
      />
    </div>
  );
}
