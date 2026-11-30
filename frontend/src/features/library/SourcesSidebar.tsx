import { useState } from "react";
import { Heart, LayoutGrid, ListMusic, Music, Plus, TriangleAlert } from "lucide-react";
import { Button, MediaRow, Collapsible, SortableList, Separator } from "my-you-eye";
import type { LibraryItem, PlaylistSummary } from "@/api";
import { queryClient } from "@/app/queryClient";
import { useRoute } from "@/app/router";
import { useIsMobile } from "@/util/useMediaQuery";
import { playlistsKey } from "./data";
import { passesChips } from "./filter";
import { PlaylistEntry } from "./PlaylistEntry";
import { PlaylistForm } from "./PlaylistForm";
import { moveEntry, removePlaylist } from "./playlistActions";
import { isListSource, paths, type Screen } from "./route";

interface Props {
  screen: Screen;
  items: LibraryItem[];
  unresolvedCount: number;
  playlists: PlaylistSummary[];
  playlistsLoaded: boolean;
}

type FormState = { open: false } | { open: true; playlist: PlaylistSummary | null };

/** Current source's name: the mobile picker label (legacy `plToggle`). */
export function sourceLabel(screen: Screen, playlists: PlaylistSummary[]): string {
  if (screen.kind === "unresolved") return "Unresolved";
  if (screen.kind === "browse") return "Browse";
  if (screen.kind !== "list") return "All Tracks";
  if (screen.source.type === "favorites") return "Favorites";
  if (screen.source.type === "playlist") {
    const id = screen.source.id;
    return playlists.find((p) => p.id === id)?.name ?? "Playlist";
  }
  return "All Tracks";
}

/** Empty slot as wide as a playlist row's ⋮ button, so every row's count sits in one column (mock R1). */
const ACTION_SLOT = <span aria-hidden className="block size-6 shrink-0" />;

export function SourcesSidebar({ screen, items, unresolvedCount, playlists, playlistsLoaded }: Props) {
  const { go } = useRoute();
  const mobile = useIsMobile();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [form, setForm] = useState<FormState>({ open: false });
  const favCount = items.reduce((n, it) => n + (it.favorite ? 1 : 0), 0);
  const activePlaylist = screen.kind === "list" && screen.source.type === "playlist" ? screen.source.id : null;

  const open = (path: string) => {
    setPickerOpen(false); // selecting a source collapses the mobile picker
    go(path);
  };

  const list = (
    <nav aria-label="Library sources" className="flex min-w-0 flex-col gap-1">
      <MediaRow
        size="sm" title="All Tracks" actions={ACTION_SLOT} fallbackIcon={<Music aria-hidden />} meta={items.length}
        active={isListSource(screen, "all")} onSelect={() => open(paths.all)}
      />
      <MediaRow
        size="sm" title="Favorites" actions={ACTION_SLOT} fallbackIcon={<Heart aria-hidden />} meta={favCount}
        active={isListSource(screen, "favorites")} onSelect={() => open(paths.favorites)}
      />
      <MediaRow
        size="sm" title="Browse By" actions={ACTION_SLOT} fallbackIcon={<LayoutGrid aria-hidden />}
        active={screen.kind === "browse"} onSelect={() => open(paths.browse)}
      />
      {(unresolvedCount > 0 || screen.kind === "unresolved") && (
        <MediaRow
          size="sm" title="Unresolved" actions={ACTION_SLOT} fallbackIcon={<TriangleAlert aria-hidden />} meta={unresolvedCount}
          active={screen.kind === "unresolved"} onSelect={() => open(paths.unresolved)}
        />
      )}
      {/* A thin line between the built-in sources and the playlists. */}
      <Separator className="my-1" />
      <SortableList
        label="Playlists"
        dragFrom="row"
        items={playlists}
        getKey={(p) => p.id}
        getLabel={(p) => p.name}
        onReorder={(from, to) => void moveEntry(playlists, from, to)}
        className="gap-1"
        empty={
          playlistsLoaded ? (
            <p className="flex min-w-0 items-center gap-2 px-3 py-2 text-xs text-muted">
              <ListMusic aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 truncate">No playlists yet</span>
            </p>
          ) : null
        }
        renderItem={(p, { handleProps }) => (
          <PlaylistEntry
            playlist={p}
            count={p.kind === "dynamic" ? items.filter((it) => passesChips(it, p.filters)).length : p.count}
            active={activePlaylist === p.id}
            handleProps={handleProps}
            onOpen={() => open(paths.playlist(p.id))}
            onEdit={() => setForm({ open: true, playlist: p })}
            onDelete={() => {
              void removePlaylist(p).then((gone) => {
                if (gone && activePlaylist === p.id) go(paths.all);
              });
            }}
          />
        )}
      />
      <Button variant="secondary" size="sm" onClick={() => setForm({ open: true, playlist: null })}>
        <Plus aria-hidden /> New playlist
      </Button>
    </nav>
  );

  return (
    <>
      {mobile ? (
        <Collapsible title={sourceLabel(screen, playlists)} open={pickerOpen} onOpenChange={setPickerOpen}>
          <div className="pt-2">{list}</div>
        </Collapsible>
      ) : (
        <aside className="w-52 shrink-0">{list}</aside>
      )}
      {form.open && (
        <PlaylistForm
          open
          onOpenChange={(o) => !o && setForm({ open: false })}
          playlist={form.playlist}
          items={items}
          onSaved={(id) => {
            void queryClient.invalidateQueries({ queryKey: playlistsKey });
            open(paths.playlist(id));
          }}
        />
      )}
    </>
  );
}
