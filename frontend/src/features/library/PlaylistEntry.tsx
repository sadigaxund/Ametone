import { EllipsisVertical, ListMusic } from "lucide-react";
import { Button, MediaRow, SortableHandle, type SortableHandleProps } from "my-you-eye";
import { playlistCoverUrl, type PlaylistSummary } from "@/api";
import { MenuButton } from "./MenuSheet";
import { usePlaylistMenu } from "./playlistMenu";
import { useState } from "react";
import { useLongPress } from "./useLongPress";
import { stopRow } from "./stopRow";

interface Props {
  playlist: PlaylistSummary;
  count: number;
  active: boolean;
  handleProps: SortableHandleProps;
  onOpen: () => void;
}

/** A playlist in the sidebar: cover, name, count and menu. The whole row drags to reorder; the grip is for the keyboard
 *  and shows only when focused. */
export function PlaylistEntry({ playlist: p, count, active, handleProps, onOpen }: Props) {
  const { sheet, items } = usePlaylistMenu(p, count);
  const [menu, setMenu] = useState(false);
  const hold = useLongPress(() => setMenu(true));
  return (
    <div onContextMenu={(e) => { e.preventDefault(); setMenu(true); }} {...hold}>
    <MediaRow
      onSelect={onOpen}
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
          <MenuButton
            open={menu} onOpenChange={setMenu} sheet={sheet} tip="Playlist actions"
            trigger={<Button variant="ghost" size="icon-sm" aria-label={`Actions for playlist ${p.name}`}><EllipsisVertical aria-hidden /></Button>}
          >
            {items}
          </MenuButton>
        </span>
      }
    />
    </div>
  );
}
