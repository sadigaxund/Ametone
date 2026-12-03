import { ArrowDownToLine, Heart, ListMusic, Pencil, Settings2, Trash2 } from "lucide-react";
import { DropdownMenuItem } from "my-you-eye";
import { playlistCoverUrl, type LibraryItem, type PlaylistDetail } from "@/api";
import { useRoute } from "@/app/router";
import { useOffline } from "@/features/offline/store";
import { useLibraryUi } from "@/stores/libraryUi";
import { BarButton, ListHeader } from "./ListHeader";
import { StatsHeader } from "./StatsHeader";
import { useShareAvailable } from "@/features/share/available";
import { fmtSize, useListMeta } from "./listMeta";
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
  const meta = useListMeta(tracks);
  const usage = useOffline((s) => s.usage);
  const editPlaylist = useLibraryUi((s) => s.patch);
  const canShare = useShareAvailable();
  if (source.type === "favorites") {
    return (
      <ListHeader
        kind="Built-in" title="Favorites" meta={meta} cover={null} fallbackIcon={<Heart aria-hidden />} tracks={tracks}
        keep={{ kind: "favorites", key: "favorites", name: "Favorites" }}
        share={canShare ? { kind: "favorites", ref: "", title: "Favorites" } : undefined}
      />
    );
  }
  if (source.type === "stats") return <StatsHeader tracks={tracks} />;
  if (source.type === "offline") {
    return (
      <ListHeader
        kind="Built-in" title="On This Device" cover={null} fallbackIcon={<ArrowDownToLine aria-hidden />} tracks={tracks}
        meta={[meta[0]!, meta[1]!, usage.kept + usage.auto ? `${fmtSize(usage.kept + usage.auto)} used` : ""]}
        middle={<BarButton label="Storage settings" onClick={() => go("settings")}><Settings2 aria-hidden /></BarButton>}
      />
    );
  }
  if (source.type !== "playlist" || !playlist) return null;
  return (
    <ListHeader
      kind={playlist.kind === "dynamic" ? "Dynamic playlist" : "Playlist"}
      title={playlist.name}
      meta={meta}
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
