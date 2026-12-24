import { Disc3, EllipsisVertical, ListPlus, Pencil } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownSubmenu, DropdownSubmenuContent, DropdownSubmenuTrigger, Tooltip } from "my-you-eye";
import type { ComponentProps } from "react";
import type { LibraryItem } from "@/api";
import { useCanEdit } from "@/app/configStore";
import { GUEST } from "@/app/guest";
import { useRoute } from "@/app/router";
import { openAddTo } from "@/features/library/AddToSheet";
import { useLibrary, usePlaylists } from "@/features/library/data";
import { isPhoneLibrary } from "@/api/server";
import { paths } from "@/features/library/route";
import { AddToEntries } from "@/features/library/RowMenu";
import { openTrackSheet } from "@/features/library/TrackSheet";
import { useTrackMenu, type MenuAction } from "@/features/library/trackMenuModel";
import { usePlayer } from "@/stores/playerStore";
import { useMediaQuery } from "@/util/useMediaQuery";

const Dots = (p: Partial<ComponentProps<typeof Button>>) => (
  <Button size="icon-sm" variant="ghost-soft" shape="round" aria-label="More for this track" {...p}><EllipsisVertical aria-hidden /></Button>
);

/** The ⋮ in the player (PLY-60): what one does with the playing track while hearing it. Greyed for a link's track and an
 *  opened file. `onLeave` closes a player that covers the page. */
export function PlayerMenu({ onLeave }: { onLeave?: () => void }) {
  const track = usePlayer((s) => s.track);
  if (GUEST || !track) return null;
  if (track.file || track.share) return <Dots disabled />;
  return <Menu track={track} onLeave={onLeave} />;
}

function Menu({ track, onLeave }: { track: LibraryItem; onLeave?: () => void }) {
  const { go } = useRoute();
  const canEdit = useCanEdit();
  const phone = useMediaQuery("(max-width: 40rem)");
  const { manual } = usePlaylists();
  const { name, addTo, keep } = useTrackMenu(track, manual, null);
  const album = track.albums?.[0] || track.album;
  // A Music Folder file beside a server: its album page is the server's, when the server has that album.
  const { items } = useLibrary();
  const albumThere = !!album && (track.id > 0 || isPhoneLibrary() || items.some((t) => t.id > 0 && (t.albums?.length ? t.albums : [t.album]).includes(album)));
  const leaveTo = (path: string) => () => {
    go(path);
    onLeave?.();
  };
  const rest: MenuAction[] = [
    ...(keep ? [keep] : []),
    { label: "Go to Album", icon: <Disc3 aria-hidden />, disabled: !albumThere, onSelect: leaveTo(paths.facet("album", album ?? "")) },
    ...(canEdit || track.id < 0 ? [{ label: "Edit", icon: <Pencil aria-hidden />, disabled: !!track.missing, onSelect: leaveTo(paths.edit(track.id)) }] : []),
  ];
  // After the sheet's own Back entry is gone, or its Back would close this one too.
  const add: MenuAction[] = addTo ? [{ label: addTo.label, icon: <ListPlus aria-hidden />, onSelect: () => void setTimeout(() => openAddTo(addTo), 200) }] : [];
  if (phone) return <Dots onClick={() => openTrackSheet({ item: track, name, addTo: null, rest: [...add, ...rest], danger: null, missing: false, plain: true })} />;
  return (
    <DropdownMenu>
      <Tooltip content="More"><DropdownMenuTrigger asChild><Dots /></DropdownMenuTrigger></Tooltip>
      <DropdownMenuContent align="start">
        {addTo && (
          <DropdownSubmenu>
            <DropdownSubmenuTrigger><ListPlus aria-hidden /> {addTo.label}</DropdownSubmenuTrigger>
            <DropdownSubmenuContent><AddToEntries addTo={addTo} /></DropdownSubmenuContent>
          </DropdownSubmenu>
        )}
        {rest.map((a) => <DropdownMenuItem key={a.label} disabled={a.disabled} onSelect={a.onSelect}>{a.icon} {a.label}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
