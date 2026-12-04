import { useState } from "react";
import { CircleCheck, FolderSearch, TriangleAlert } from "lucide-react";
import { discoverLibrary } from "@/api";
import { isPhoneLibrary } from "@/api/server";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { EmptyState } from "my-you-eye";
import { BarButton, ListHeader } from "./ListHeader";
import { useCrumbs } from "./crumbs";
import { useListStats } from "./listMeta";
import { libraryKey, useLibrary, usePlaylists } from "./data";
import { LibraryToolbar } from "./LibraryToolbar";
import { TrackList, TrackListSkeleton } from "./TrackList";
import { useVisible } from "./useVisible";

/** Look for New Files: audio in the library folder that nothing points to yet (subfolders too; exact copies of
 *  tracks you have are left alone). Tagged ones go straight to Browse, the rest wait here. */
async function lookForNewFiles(setBusy: (b: boolean) => void) {
  setBusy(true);
  try {
    const n = (await discoverLibrary(true)).discovered;
    await queryClient.invalidateQueries({ queryKey: libraryKey });
    toastInfo(n ? `Found ${n} new file${n === 1 ? "" : "s"}` : "No new files", n ? "Tagged ones are in Browse; the rest wait here." : undefined);
  } catch (e) {
    toastError(`Could not look for files: ${e instanceof Error ? e.message : "failed"}`);
  } finally {
    setBusy(false);
  }
}

/**
 * `#/library/unresolved`: a list like any other (docs/plan.md 15.3): tracks without a title or artist, waiting for
 * their details. Filled by several files or a folder brought in on Import, and by Look for New Files.
 */
export function UnresolvedScreen() {
  const data = useLibrary();
  const { playlists } = usePlaylists();
  const [busy, setBusy] = useState(false);
  const v = useVisible({ type: "all" }, data.unresolved);
  const { library } = useCrumbs();
  const stats = useListStats(v.visible);
  const phone = isPhoneLibrary();
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ListHeader
        crumbs={[library]} kind="Built-in" title="Unresolved" stats={stats} cover={null} fallbackIcon={<TriangleAlert aria-hidden />} tracks={v.visible}
        sub={phone ? "Files without a title or artist tag. Saving their details moves them into Browse." : "Tracks without a title or artist. Saving their details moves them into Browse."}
        extra={!phone && (
          <BarButton label={busy ? "Looking for New Files…" : "Look for New Files"} tip="Audio in the library folder that is not in the library yet" onClick={() => !busy && void lookForNewFiles(setBusy)}>
            <FolderSearch aria-hidden />
          </BarButton>
        )}
      />
      {data.status === "pending" ? (
        <TrackListSkeleton />
      ) : data.unresolved.length === 0 ? (
        <EmptyState
          icon={<CircleCheck aria-hidden />}
          title="No unresolved tracks"
          description={phone ? "Files without a title or artist tag show up here." : "Files brought in without a title or artist show up here."}
        />
      ) : (
        <>
          <LibraryToolbar items={data.unresolved} v={v} playlistOrder={false} />
          <TrackList
            v={v} libraryCount={data.unresolved.length} contextLabel="Unresolved" editOnSelect
            manualPlaylists={playlists.filter((p) => p.kind !== "dynamic")}
          />
        </>
      )}
    </div>
  );
}
