import { useState } from "react";
import { CheckCheck, CircleCheck, FolderSearch, TriangleAlert } from "lucide-react";
import { discoverLibrary, type LibraryItem } from "@/api";
import { isPhoneLibrary } from "@/api/server";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { EmptyState } from "my-you-eye";
import { BarButton, ListHeader } from "./ListHeader";
import { useCrumbs } from "./crumbs";
import { useListStats } from "./listMeta";
import { libraryKey, useLibrary, usePlaylists } from "./data";
import { LibraryToolbar } from "./LibraryToolbar";
import { TrackList, TrackListSkeleton } from "./TrackList";
import { useVisible } from "./useVisible";
import { resolveHere } from "./unresolvedActions";
import { useCanEdit, useIsServerAdmin } from "@/app/configStore";

/** Look for New Files: audio in the library folder that nothing points to yet (subfolders too; exact copies of
 *  tracks you have are left alone). They go straight into the library. */
async function lookForNewFiles(setBusy: (b: boolean) => void) {
  setBusy(true);
  try {
    const n = (await discoverLibrary(true)).discovered;
    // full-refetch: the server found any number of new files in the folder.
    if (n) await queryClient.invalidateQueries({ queryKey: libraryKey });
    toastInfo(n ? `Found ${n} new file${n === 1 ? "" : "s"}` : "No new files");
  } catch (e) {
    toastFail("Could not look for new files", "Look for files failed", e);
  } finally {
    setBusy(false);
  }
}

/** Resolve All: every track in Unresolved goes in as it is, after one confirm. */
async function resolveAll(tracks: LibraryItem[], setBusy: (b: boolean) => void) {
  const k = tracks.length;
  const ok = await confirm({
    title: "Resolve All?",
    description: `${k} track${k === 1 ? "" : "s"} leave${k === 1 ? "s" : ""} Unresolved and go into the library as ${k === 1 ? "it is" : "they are"}.`,
    confirmLabel: "Resolve All",
  });
  if (!ok) return;
  setBusy(true);
  try {
    const n = await resolveHere(tracks); // in place (VIS-25)
    toastInfo(`Resolved ${n} track${n === 1 ? "" : "s"}`);
  } catch (e) {
    toastFail("Could not resolve those tracks", "Resolve all failed", e);
  } finally {
    setBusy(false);
  }
}

/** `#/library/unresolved`: the tracks set aside, as a list like any other. */
export function UnresolvedScreen() {
  const data = useLibrary();
  const { manual } = usePlaylists();
  const [busy, setBusy] = useState(false);
  const v = useVisible({ type: "all" }, data.unresolved);
  const { library } = useCrumbs();
  const stats = useListStats(v.visible);
  const phone = isPhoneLibrary();
  const canEdit = useCanEdit();
  const admin = useIsServerAdmin();
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ListHeader
        crumbs={[library]} kind="Built-in" info="Tracks you set aside wait here, outside your library. Resolve puts them into the library as they are. Review opens them in the editor." title="Unresolved" stats={stats} cover={null} fallbackIcon={<TriangleAlert aria-hidden />} tracks={v.visible}
        extra={(
          <>
            {canEdit && data.unresolved.length > 0 && (
              <BarButton label="Resolve All" tip="Put every track here into the library as it is" onClick={() => !busy && void resolveAll(data.unresolved, setBusy)}>
                <CheckCheck aria-hidden />
              </BarButton>
            )}
            {!phone && admin && (
              <BarButton label={busy ? "Looking for New Files…" : "Look for New Files"} tip="Audio in the library folder that is not in the library yet" onClick={() => !busy && void lookForNewFiles(setBusy)}>
                <FolderSearch aria-hidden />
              </BarButton>
            )}
          </>
        )}
      />
      {data.status === "pending" ? (
        <TrackListSkeleton />
      ) : data.unresolved.length === 0 ? (
        <EmptyState
          icon={<CircleCheck aria-hidden />}
          title="No unresolved tracks"
        />
      ) : (
        <>
          <LibraryToolbar items={data.unresolved} v={v} playlistOrder={false} heartOff="Tracks in Unresolved cannot be favorites" />
          <TrackList
            v={v} libraryCount={data.unresolved.length} contextLabel="Unresolved" selectKind="unresolved"
            manualPlaylists={manual}
          />
        </>
      )}
    </div>
  );
}
