import { APP_BUILD } from "@/app/appBuild";
import { useState } from "react";
import { ArrowDownToLine, Heart, LayoutGrid, ListMusic, Plus, Smartphone, Trash2, TriangleAlert } from "lucide-react";
import { usePhoneFolders } from "./phoneFolders";
import { useShareLinks } from "@/features/share/links";
import { SharedEntry } from "@/features/share/SharedEntry";
import { SharedWithMeGroup } from "@/features/guest/SharedWithMeEntry";
import { findSaved } from "@/features/guest/sharedWithMe";
import { Button, MediaRow, Collapsible, SortableList, Separator, Tooltip } from "my-you-eye";
import { GroupHeading } from "./GroupHeading";
import { BuiltinEntry } from "./BuiltinEntry";
import { PinnedEntry } from "./PinnedEntry";
import { movePin, usePins } from "./pins";
import { useQuery } from "@tanstack/react-query";
import { listTrash, type LibraryItem, type PlaylistDetail, type PlaylistSummary } from "@/api";
import { queryClient } from "@/app/queryClient";
import { replaceWith, useRoute } from "@/app/router";
import { useKeepAvailable } from "@/features/offline/keep";
import { useStoredIds } from "@/features/offline/useStoredIds";
import { useLibraryUi } from "@/stores/libraryUi";
import { useIsMobile } from "@/util/useMediaQuery";
import { playlistKey, playlistsKey } from "./data";
import { dynamicTracks } from "./filter";
import { PlaylistEntry } from "./PlaylistEntry";
import { PlaylistForm } from "./PlaylistForm";
import { moveEntry, removePlaylist } from "./playlistActions";
import { isListSource, paths, type Screen } from "./route";
import { useFeature } from "@/app/configStore";

interface Props {
  screen: Screen;
  items: LibraryItem[];
  unresolvedCount: number;
  playlists: PlaylistSummary[];
  playlistsLoaded: boolean;
  /** Told the address before a pick opens it (LibraryView shows it without holding up the picker). */
  onPick: (path: string) => void;
}

type FormState = { open: false } | { open: true; playlist: PlaylistSummary | null };

/** Current source's name: the mobile picker label (legacy `plToggle`). */
export function sourceLabel(screen: Screen, playlists: PlaylistSummary[], folders: { key: string; name: string }[] = []): string {
  if (screen.kind === "unresolved") return "Unresolved";
  if (screen.kind === "trash") return "Trash";
  if (screen.kind === "browse") return "Browse";
  if (screen.kind === "shared") return "Shared";
  if (screen.kind === "link") return findSaved(screen.link)?.title ?? "Shared with You";
  if (screen.kind !== "list") return "Browse";
  if (screen.source.type === "favorites") return "Favorites";
  if (screen.source.type === "offline") return "Kept Offline";
  if (screen.source.type === "folder") { const id = screen.source.id; return folders.find((f) => f.key === id)?.name ?? "Folder"; }
  if (screen.source.type === "playlist") {
    const id = screen.source.id;
    return playlists.find((p) => p.id === id)?.name ?? "Playlist";
  }
  return "Browse";
}

/** Empty slot as wide as a playlist row's ⋮ button, so every row's count sits in one column (mock R1). */
const ACTION_SLOT = <span aria-hidden className="block size-6 shrink-0" />;

export function SourcesSidebar({ screen, items, unresolvedCount, playlists, playlistsLoaded, onPick }: Props) {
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
  const pins = usePins();
  const hasTrash = useFeature("trash"); // an older server without one shows none (api/compat.ts)
  // Its count, like every other built-in (owner 2026-12-10); the same query as the Trash page.
  const trashCount = useQuery({ queryKey: ["trash"], queryFn: listTrash, enabled: hasTrash }).data?.items.length;
  // A pinned group's page lights up its own row, not Browse.
  const pinnedOpen = screen.kind === "browse" && pins.some((p) => p.field === screen.field && p.value === screen.value);

  const open = (path: string) => {
    setPickerOpen(false); // selecting a source collapses the mobile picker
    onPick(path);
    go(path);
  };

  const list = (
    <nav aria-label="Library sources" className="flex min-w-0 flex-col gap-1">
      <MediaRow
        size="sm" title="Browse" actions={ACTION_SLOT} fallbackIcon={<LayoutGrid aria-hidden />} meta={items.length}
        active={isListSource(screen, "all") || (screen.kind === "browse" && !pinnedOpen)} onSelect={() => open(paths.all)}
      />
      <BuiltinEntry title="Favorites" tracks={items.filter((it) => it.favorite)} keep={{ kind: "favorites", key: "favorites", name: "Favorites" }}>
        {(slot) => (
          <MediaRow
            size="sm" title="Favorites" actions={slot} fallbackIcon={<Heart aria-hidden />} meta={favCount}
            active={isListSource(screen, "favorites")} onSelect={() => open(paths.favorites)}
          />
        )}
      </BuiltinEntry>
      {canKeep && (
        <BuiltinEntry title="Kept Offline" tracks={items.filter((it) => stored.has(it.id))}>
          {(slot) => (
            <MediaRow
              size="sm" title="Kept Offline" actions={slot} fallbackIcon={<ArrowDownToLine aria-hidden />} meta={storedCount}
              active={isListSource(screen, "offline")} onSelect={() => open(paths.offline)}
            />
          )}
        </BuiltinEntry>
      )}
      {/* The phone's one Music Folder, a built-in (owner 2026-12-10: no Folders heading for a single folder), in the
          phone's library and beside a server. */}
      {APP_BUILD && folders.slice(-1).map((f) => (
        <MediaRow
          key={f.key} size="sm" title="Music Folder" actions={ACTION_SLOT} fallbackIcon={<Smartphone aria-hidden />} meta={f.count}
          active={screen.kind === "list" && screen.source.type === "folder" && screen.source.id === f.key} onSelect={() => open(paths.folder(f.key))}
        />
      ))}
      {/* Always there (user 2026-12-04). */}
      <MediaRow
        size="sm" title="Unresolved" actions={ACTION_SLOT} fallbackIcon={<TriangleAlert aria-hidden />} meta={unresolvedCount}
        active={screen.kind === "unresolved"} onSelect={() => open(paths.unresolved)}
      />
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
                if (gone && activePlaylist === p.id) replaceWith(paths.all);
              });
            }}
          />
        )}
      />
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
      {/* Links other people shared, saved on this device (W1, docs/plan.md 26): under your own Shared lists. */}
      <SharedWithMeGroup current={screen.kind === "link" ? screen.link : null} onOpen={(l) => open(paths.link(l))} />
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
      {/* The very bottom, always there so the sidebar never jumps (the phone's own library has a Trash too, 2026-12-08). */}
      {hasTrash && (
        <>
          <Separator className="my-1" />
          <MediaRow
            size="sm" title="Trash" actions={ACTION_SLOT} fallbackIcon={<Trash2 aria-hidden />} meta={trashCount}
            active={screen.kind === "trash"} onSelect={() => open(paths.trash)}
          />
        </>
      )}
    </nav>
  );

  return (
    <>
      {mobile ? (
        <div className="sources-toggle">
          <Collapsible title={sourceLabel(screen, playlists, folders)} open={pickerOpen} onOpenChange={setPickerOpen}>
            <div className="pt-2">{list}</div>
          </Collapsible>
        </div>
      ) : (
        <aside className="w-56 shrink-0">{list}</aside>
      )}
      {shown.open && (
        <PlaylistForm
          open
          onOpenChange={(o) => !o && closeForm()}
          playlist={shown.open ? shown.playlist : null}
          items={items}
          onSaved={(saved) => {
            // Into the sidebar's list from the server's answer (VIS-25): a manual playlist keeps its count.
            queryClient.setQueryData<{ items: PlaylistSummary[] }>(playlistsKey, (d) => {
              if (!d) return d;
              const had = d.items.find((x) => x.id === saved.id);
              const next = { ...saved, count: had?.count ?? 0 };
              return { ...d, items: had ? d.items.map((x) => (x.id === saved.id ? next : x)) : [...d.items, next] };
            });
            queryClient.setQueryData<PlaylistDetail>(playlistKey(saved.id), (d) => d && { ...d, ...saved, count: d.count });
            open(paths.playlist(saved.id));
          }}
        />
      )}
    </>
  );
}
