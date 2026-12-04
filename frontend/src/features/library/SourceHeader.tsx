import { ArrowDownToLine, Heart, ListMusic, Pencil, Settings2, Trash2 } from "lucide-react";
import { DropdownMenuItem } from "my-you-eye";
import { playlistCoverUrl, type LibraryItem, type PlaylistDetail } from "@/api";
import { useRoute } from "@/app/router";
import { useOffline } from "@/features/offline/store";
import { useLibraryUi } from "@/stores/libraryUi";
import { BarButton, ListHeader } from "./ListHeader";
import { StatsHeader } from "./StatsHeader";
import { FolderHeader } from "./FolderHeader";
import { useCrumbs } from "./crumbs";
import { useShareAvailable } from "@/features/share/available";
import { fmtSize, useListStats } from "./listMeta";
import { removePlaylist } from "./playlistActions";
import { paths, type ListSource } from "./route";

interface Props {
  source: ListSource;
  /** Tracks on screen (after search and filters): what Play and Shuffle play. */
  tracks: LibraryItem[];
  playlist: PlaylistDetail | undefined;
}

/** The shared list header for Favorites, On This Device and playlists (Browse has its cover row instead). */
export function SourceHeader({ source, tracks, playlist }: Props) {
  const { go } = useRoute();
  const stats = useListStats(tracks);
  const usage = useOffline((s) => s.usage);
  const editPlaylist = useLibraryUi((s) => s.patch);
  const canShare = useShareAvailable();
  const { library } = useCrumbs();
  if (source.type === "favorites") {
    return (
      <ListHeader
        crumbs={[library]} kind="Built-in" title="Favorites" stats={stats} cover={null} fallbackIcon={<Heart aria-hidden />} tracks={tracks}
        keep={{ kind: "favorites", key: "favorites", name: "Favorites" }}
        share={canShare ? { kind: "favorites", ref: "", title: "Favorites" } : undefined}
      />
    );
  }
  if (source.type === "stats") return <StatsHeader tracks={tracks} />;
  if (source.type === "folder") return <FolderHeader id={source.id} tracks={tracks} />;
  if (source.type === "offline") {
    return (
      <ListHeader
        crumbs={[library]} kind="Built-in" title="On This Device" cover={null} fallbackIcon={<ArrowDownToLine aria-hidden />} tracks={tracks}
        stats={[stats[0]!, stats[1]!, { label: "Used", value: usage.kept + usage.auto ? fmtSize(usage.kept + usage.auto) : "" }]}
        middle={<BarButton label="Storage settings" onClick={() => go("settings")}><Settings2 aria-hidden /></BarButton>}
      />
    );
  }
  if (source.type !== "playlist" || !playlist) return null;
  return (
    <ListHeader
      crumbs={[library, { label: "Playlists" }]}
      kind={playlist.kind === "dynamic" ? "Dynamic" : undefined}
      title={playlist.name}
      stats={stats}
      cover={playlist.has_cover ? playlistCoverUrl(playlist.id, playlist.updated_at, 300) : null}
      fallbackIcon={<ListMusic aria-hidden />}
      tracks={tracks}
      keep={{ kind: "playlist", key: playlist.id, name: playlist.name }}
      share={canShare ? { kind: "playlist", ref: playlist.id, title: playlist.name } : undefined}
      menu={
        <>
          <DropdownMenuItem onSelect={() => editPlaylist({ editPlaylistId: playlist.id })}><Pencil aria-hidden /> Edit playlist</DropdownMenuItem>
          <DropdownMenuItem destructive onSelect={() => void removePlaylist(playlist).then((gone) => gone && go(paths.all))}>
            <Trash2 aria-hidden /> Delete playlist
          </DropdownMenuItem>
        </>
      }
    />
  );
}
