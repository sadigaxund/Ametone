import { isPhoneLibrary } from "@/api/server";
import { useState } from "react";
import { ArrowDownToLine, Folder, FolderPlus, Heart, LayoutGrid, ListMusic, Plus, TriangleAlert } from "lucide-react";
import { addFolder, addedText } from "@/api/local/library";
import { toastError, toastInfo } from "@/app/toast";
import { usePhoneFolders } from "./phoneFolders";
import { useShareLinks } from "@/features/share/links";
import { SharedEntry } from "@/features/share/SharedEntry";
import { Button, MediaRow, Collapsible, SortableList, Separator, Tooltip } from "my-you-eye";
import { PinnedEntry } from "./PinnedEntry";
import { movePin, usePins } from "./pins";
import type { LibraryItem, PlaylistSummary } from "@/api";
import { queryClient } from "@/app/queryClient";
import { useRoute } from "@/app/router";
import { useKeepAvailable } from "@/features/offline/keep";
import { useStoredIds } from "@/features/offline/useStoredIds";
import { useLibraryUi } from "@/stores/libraryUi";
import { useIsMobile } from "@/util/useMediaQuery";
import { playlistsKey } from "./data";
import { dynamicTracks } from "./filter";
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
export function sourceLabel(screen: Screen, playlists: PlaylistSummary[], folders: { key: string; name: string }[] = []): string {
  if (screen.kind === "unresolved") return "Unresolved";
  if (screen.kind === "browse") return "Browse";
  if (screen.kind === "shared") return "Shared";
  if (screen.kind !== "list") return "Browse";
  if (screen.source.type === "favorites") return "Favorites";
  if (screen.source.type === "offline") return "On This Device";
  if (screen.source.type === "folder") { const id = screen.source.id; return folders.find((f) => f.key === id)?.name ?? "Folder"; }
  if (screen.source.type === "playlist") {
    const id = screen.source.id;
    return playlists.find((p) => p.id === id)?.name ?? "Playlist";
  }
  return "Browse";
}

/** A sidebar group's small heading, with an optional button at its end (New Playlist). */
function GroupHeading({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-2 pl-3">
      <h2 className="m-0 text-xs font-medium uppercase tracking-wider text-muted">{title}</h2>
      {action}
    </div>
  );
}

/** Empty slot as wide as a playlist row's ⋮ button, so every row's count sits in one column (mock R1). */
const ACTION_SLOT = <span aria-hidden className="block size-6 shrink-0" />;

export function SourcesSidebar({ screen, items, unresolvedCount, playlists, playlistsLoaded }: Props) {
  const { go } = useRoute();
  const mobile = useIsMobile();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [form, setForm] = useState<FormState>({ open: false });
  // A list header's "Edit playlist" opens the same form the sidebar uses.
  const editId = useLibraryUi((s) => s.editPlaylistId);
  const patchUi = useLibraryUi((s) => s.patch);
  const requested = editId ? (playlists.find((x) => x.id === editId) ?? null) : null;
  const shown: FormState = requested ? { open: true, playlist: requested } : form;
  const closeForm = () => {
    setForm({ open: false });
    if (editId) patchUi({ editPlaylistId: null });
  };
  const favCount = items.reduce((n, it) => n + (it.favorite ? 1 : 0), 0);
  const canKeep = useKeepAvailable();
  const stored = useStoredIds();
  const storedCount = items.reduce((n, it) => n + (stored.has(it.id) ? 1 : 0), 0);
  const activePlaylist = screen.kind === "list" && screen.source.type === "playlist" ? screen.source.id : null;
  const links = useShareLinks();
  const folders = usePhoneFolders();
  const addPhoneFolder = () =>
    void addFolder().then((n) => { if (n !== null) toastInfo(addedText(n)); return queryClient.invalidateQueries(); }).catch((e: unknown) => toastError(e instanceof Error ? e.message : String(e)));
  const pins = usePins();
  // A pinned group's page lights up its own row, not Browse.
  const pinnedOpen = screen.kind === "browse" && pins.some((p) => p.field === screen.field && p.value === screen.value);

  const open = (path: string) => {
    setPickerOpen(false); // selecting a source collapses the mobile picker
    go(path);
  };

  const list = (
    <nav aria-label="Library sources" className="flex min-w-0 flex-col gap-1">
      <MediaRow
        size="sm" title="Browse" actions={ACTION_SLOT} fallbackIcon={<LayoutGrid aria-hidden />} meta={items.length}
        active={isListSource(screen, "all") || (screen.kind === "browse" && !pinnedOpen)} onSelect={() => open(paths.all)}
      />
      <MediaRow
        size="sm" title="Favorites" actions={ACTION_SLOT} fallbackIcon={<Heart aria-hidden />} meta={favCount}
        active={isListSource(screen, "favorites")} onSelect={() => open(paths.favorites)}
      />
      {canKeep && (
        <MediaRow
          size="sm" title="On This Device" actions={ACTION_SLOT} fallbackIcon={<ArrowDownToLine aria-hidden />} meta={storedCount}
          active={isListSource(screen, "offline")} onSelect={() => open(paths.offline)}
        />
      )}
      {/* Always there (user 2026-12-04). */}
      <MediaRow
        size="sm" title="Unresolved" actions={ACTION_SLOT} fallbackIcon={<TriangleAlert aria-hidden />} meta={unresolvedCount}
        active={screen.kind === "unresolved"} onSelect={() => open(paths.unresolved)}
      />
      {isPhoneLibrary() && (
        <>
          {/* The phone library's folders (docs/plan.md 9b), right after the built-ins; Add Folder is the + on the heading. */}
          <Separator className="my-1" />
          <GroupHeading
            title="Folders"
            action={
              <Tooltip content="Add Folder">
                <Button variant="ghost" size="icon-sm" aria-label="Add Folder" onClick={addPhoneFolder}><FolderPlus aria-hidden /></Button>
              </Tooltip>
            }
          />
          {folders.length === 0 && (
            <p className="flex min-w-0 items-center gap-2 px-3 py-2 text-xs text-muted">
              <Folder aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 truncate">No folders yet</span>
            </p>
          )}
          {folders.map((f) => (
            <MediaRow
              key={f.key} size="sm" title={f.name} actions={ACTION_SLOT} fallbackIcon={<Folder aria-hidden />} meta={f.count}
              active={screen.kind === "list" && screen.source.type === "folder" && screen.source.id === f.key} onSelect={() => open(paths.folder(f.key))}
            />
          ))}
        </>
      )}
      {/* A thin line between the built-in sources and the playlists; each group below has a small heading, and New
          Playlist sits on the Playlists heading so the groups follow each other without a button between them. */}
      <Separator className="my-1" />
      <GroupHeading
        title="Playlists"
        action={
          <Tooltip content="New Playlist">
            <Button variant="ghost" size="icon-sm" aria-label="New Playlist" onClick={() => setForm({ open: true, playlist: null })}>
              <Plus aria-hidden />
            </Button>
          </Tooltip>
        }
      />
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
            count={p.kind === "dynamic" ? dynamicTracks(items, p.filters, p.sort).length : p.count}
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
      {pins.length > 0 && (
        <>
          <Separator className="my-1" />
          <GroupHeading title="Pinned" />
          <SortableList
            label="Pinned groups"
            dragFrom="row"
            items={pins}
            getKey={(p) => `${p.field}\u0000${p.value}`}
            getLabel={(p) => p.value}
            onReorder={movePin}
            className="gap-1"
            renderItem={(p, { handleProps }) => (
              <PinnedEntry
                pin={p} items={items} handleProps={handleProps}
                active={screen.kind === "browse" && screen.field === p.field && screen.value === p.value}
                onOpen={() => open(paths.facet(p.field, p.value))}
              />
            )}
          />
        </>
      )}
      {links.length > 0 && (
        <>
          {/* Your Shared lists under your playlists, each with how long it has left. */}
          <Separator className="my-1" />
          <GroupHeading title="Shared" />
          {links.map((s) => (
            <SharedEntry key={s.token} s={s} active={screen.kind === "shared" && screen.token === s.token} onOpen={() => open(paths.shared(s.token))} />
          ))}
        </>
      )}
    </nav>
  );

  return (
    <>
      {mobile ? (
        <Collapsible title={sourceLabel(screen, playlists, folders)} open={pickerOpen} onOpenChange={setPickerOpen}>
          <div className="pt-2">{list}</div>
        </Collapsible>
      ) : (
        <aside className="w-56 shrink-0">{list}</aside>
      )}
      {shown.open && (
        <PlaylistForm
          open
          onOpenChange={(o) => !o && closeForm()}
          playlist={shown.open ? shown.playlist : null}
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
