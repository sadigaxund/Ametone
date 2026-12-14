import { APP_BUILD } from "@/app/appBuild";
import { useSelecting, type SelectionKind } from "@/stores/selection";
import { isPhoneLibrary } from "@/api/server";
import { chooseMusicFolder } from "@/api/local/library";
import { openConnect } from "@/app/connect";
import { flushSync } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button, EmptyState, Skeleton, SortableHandle, SortableList } from "my-you-eye";
import { ArrowDownToLine, ListMusic, Music, SearchX } from "lucide-react";
import { reorderPlaylistTracks, type LibraryItem, type PlaylistDetail, type PlaylistSummary } from "@/api";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { useRoute } from "@/app/router";
import { useLibraryUi } from "@/stores/libraryUi";
import { playlistKey } from "./data";
import { trackKey } from "./filter";
import { TrackRow } from "./TrackRow";
import type { Visible } from "./useVisible";

export function TrackListSkeleton() {
  return (
    <div className="flex w-full flex-col gap-1" aria-busy="true" aria-label="Loading tracks">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 p-1.5">
          <Skeleton shape="rect" className="size-12 shrink-0" />
          {/* Spans the row like a track (title, details, length at the end), so it follows the toolbar's width. */}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton shape="text" />
            <Skeleton shape="text" width="55%" />
          </div>
          <Skeleton shape="text" className="w-10 shrink-0" />
        </div>
      ))}
    </div>
  );
}

interface Props {
  v: Visible;
  /** Resolved tracks in the whole library (zero-state check). */
  libraryCount: number;
  contextLabel: string;
  manualPlaylists: PlaylistSummary[];
  /** Rows open the editor instead of playing (unresolved view). */
  editOnSelect?: boolean;
  /** The selection bar's actions for this list (selection.ts). */
  selectKind?: SelectionKind;
}

function Zero({ v, libraryCount }: Pick<Props, "v" | "libraryCount">) {
  const { go } = useRoute();
  const qc = useQueryClient();
  const patch = useLibraryUi((s) => s.patch);
  if (libraryCount === 0 && isPhoneLibrary()) {
    // The Android app without a server (phase 9): an invitation, never a wall.
    return (
      <EmptyState
        icon={<Music aria-hidden />}
        title="Your library is empty"
        description="Choose the folder your music is in on this phone, or connect to an Ametone server."
        action={
          <span className="flex flex-wrap justify-center gap-2">
            {/* The phone's one Music Folder (docs/plan.md 15.4b), the same as Settings › Library: picking another replaces it. */}
            <Button variant="primary" onClick={() => void chooseMusicFolder().then((n) => { if (n !== null) toastInfo(n ? `Added ${n} track${n === 1 ? "" : "s"}` : "Music Folder chosen, it has no music yet"); return qc.invalidateQueries(); }).catch((e: unknown) => toastFail("Could not use that folder", "Choose Music Folder failed", e))}>Choose Music Folder</Button>
            <Button variant="secondary" onClick={openConnect}>Connect to a Server</Button>
          </span>
        }
      />
    );
  }
  if (libraryCount === 0) {
    return (
      <EmptyState
        icon={<Music aria-hidden />}
        title="Your library is empty"
        description={APP_BUILD ? "Import audio files and they will show up here." : "Download a track and it will show up here."}
        action={APP_BUILD
          ? <Button variant="primary" onClick={() => go("import")}>Import Files</Button>
          : <Button variant="primary" onClick={() => go("import")}>Go to Import</Button>}
      />
    );
  }
  if (v.offlineSource && v.sourceCount === 0) {
    return (
      <EmptyState
        icon={<ArrowDownToLine aria-hidden />}
        title="Nothing kept offline yet"
        description="Keep a track or playlist offline from its menu, or turn on Automatic Copies in Settings."
      />
    );
  }
  if (v.narrowed) {
    return (
      <EmptyState
        icon={<SearchX aria-hidden />}
        title="No tracks match."
        description="Try a different search or remove a filter."
        action={
          <Button variant="secondary" onClick={() => { patch({ search: "", filters: [], favOnly: false, offlineOnly: false, missingOnly: false }); if (v.favOnly) go("library"); }}>
            Clear search and filters
          </Button>
        }
      />
    );
  }
  if (v.playlist) {
    return v.playlist.kind === "manual" ? (
      <EmptyState icon={<ListMusic aria-hidden />} title="This playlist is empty" description={'Open a track\'s menu and choose "Add to playlist".'} />
    ) : (
      <EmptyState icon={<ListMusic aria-hidden />} title="No tracks match this playlist's filters." description="Edit the playlist to change its filters." />
    );
  }
  return <EmptyState icon={<Music aria-hidden />} title="No tracks match." />;
}

/**
 * The rendered list. Plain (non-virtualised) like the legacy list: rows have lazy covers, and the page
 * (or `#app-main` on mobile) is the scroll container, which a fixed-height VirtualList would replace.
 */
export function TrackList({ v, libraryCount, contextLabel, manualPlaylists, editOnSelect, selectKind }: Props) {
  const qc = useQueryClient();
  // While selecting, a playlist's drag handle stays where it is but does not respond (owner, 2026-12-08).
  const selecting = useSelecting();
  if (v.visible.length === 0) return <Zero v={v} libraryCount={libraryCount} />;
  const pid = v.playlist?.kind === "manual" ? v.playlist.id : null;
  const row = (it: LibraryItem, i: number, leading?: React.ReactNode) => (
    <TrackRow
      key={it.id} item={it} list={v.visible} index={i} contextLabel={contextLabel}
      manualPlaylists={manualPlaylists} inPlaylistId={pid} leading={leading} editOnSelect={editOnSelect} selectKind={selectKind}
    />
  );

  if (!v.manualOrder || v.narrowed || !v.playlist) {
    return <div role="list" className="flex min-w-0 flex-col gap-0.5">{v.visible.map((it, i) => row(it, i))}</div>;
  }

  const playlist = v.playlist;
  const reorder = async (from: number, to: number) => {
    const ids = v.visible.map(trackKey);
    const [moved] = ids.splice(from, 1);
    if (moved === undefined) return;
    ids.splice(to, 0, moved);
    // Ids of tracks missing from the library keep their relative place after the visible ones.
    const hidden = playlist.track_ids.filter((id) => !ids.includes(id));
    const next = [...ids, ...hidden];
    // Drawn in the same task as the drop: the list clears its drag offsets at once, so a later render would show
    // the old order for a moment (the old track flashing in the drop spot).
    flushSync(() => qc.setQueryData<PlaylistDetail>(playlistKey(playlist.id), { ...playlist, track_ids: next }));
    try {
      await reorderPlaylistTracks(playlist.id, next);
    } catch {
      // Refused: the order before the drag comes back (VIS-25), with an error.
      qc.setQueryData<PlaylistDetail>(playlistKey(playlist.id), playlist);
      toastError("Could not change the order");
    }
  };

  return (
    <SortableList
      label={`Tracks in ${playlist.name}`}
      items={v.visible}
      getKey={(it) => String(it.id)}
      getLabel={(it) => it.title || it.filename}
      onReorder={(f, t) => void reorder(f, t)}
      className="gap-0.5"
      renderItem={(it, { index, handleProps }) => row(it, index, <span inert={selecting} className={selecting ? "opacity-40" : undefined}><SortableHandle handleProps={handleProps} /></span>)}
    />
  );
}
