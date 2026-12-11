import { useState } from "react";
import { CircleCheck, FolderSearch, ListChecks, TriangleAlert } from "lucide-react";
import { discoverLibrary, type LibraryItem } from "@/api";
import { isPhoneLibrary } from "@/api/server";
import { confirm } from "@/app/confirm";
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
import { addAsTheyAre } from "./select/selectActions";
import { useCanEdit } from "@/app/configStore";

/** Look for New Files: audio in the library folder that nothing points to yet (subfolders too; exact copies of
 *  tracks you have are left alone). They go straight into the library. */
async function lookForNewFiles(setBusy: (b: boolean) => void) {
  setBusy(true);
  try {
    const n = (await discoverLibrary(true)).discovered;
    await queryClient.invalidateQueries({ queryKey: libraryKey });
    toastInfo(n ? `Found ${n} new file${n === 1 ? "" : "s"}` : "No new files", n ? "They are in the library." : undefined);
  } catch (e) {
    toastError(`Could not look for files: ${e instanceof Error ? e.message : "failed"}`);
  } finally {
    setBusy(false);
  }
}

/** Add All to Library: every track in Unresolved goes in as it is, after one confirm (docs/plan.md 30). */
async function addAllToLibrary(tracks: LibraryItem[], setBusy: (b: boolean) => void) {
  const k = tracks.length;
  const ok = await confirm({
    title: "Add All to Library?",
    description: `${k} track${k === 1 ? "" : "s"} leave${k === 1 ? "s" : ""} Unresolved and go into the library as ${k === 1 ? "it is" : "they are"}. A missing title or artist shows as No Title or No Artist.`,
    confirmLabel: "Add All",
  });
  if (!ok) return;
  setBusy(true);
  try {
    const n = await addAsTheyAre(tracks);
    await Promise.all([queryClient.invalidateQueries({ queryKey: libraryKey }), queryClient.invalidateQueries({ queryKey: ["phone-folders"] })]);
    toastInfo(`Added ${n} track${n === 1 ? "" : "s"} to the library`);
  } catch (e) {
    toastError(`Could not add them: ${e instanceof Error ? e.message : "failed"}`);
  } finally {
    setBusy(false);
  }
}

/**
 * `#/library/unresolved`: a list like any other (docs/plan.md 15.3): the review-later inbox, only tracks set aside with
 * Review Later (docs/plan.md 30). A file without a title or artist goes into the library like any other.
 */
export function UnresolvedScreen() {
  const data = useLibrary();
  const { playlists } = usePlaylists();
  const [busy, setBusy] = useState(false);
  const v = useVisible({ type: "all" }, data.unresolved);
  const { library } = useCrumbs();
  const stats = useListStats(v.visible);
  const phone = isPhoneLibrary();
  const canEdit = useCanEdit();
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ListHeader
        crumbs={[library]} kind="Built-in" info="Tracks you set aside with Review Later wait here. Add as They Are takes them in, Review One by One fills them in." title="Unresolved" stats={stats} cover={null} fallbackIcon={<TriangleAlert aria-hidden />} tracks={v.visible}
        extra={(
          <>
            {canEdit && data.unresolved.length > 0 && (
              <BarButton label="Add All to Library" tip="Add every track here to the library as it is" onClick={() => !busy && void addAllToLibrary(data.unresolved, setBusy)}>
                <ListChecks aria-hidden />
              </BarButton>
            )}
            {!phone && (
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
          <LibraryToolbar items={data.unresolved} v={v} playlistOrder={false} />
          <TrackList
            v={v} libraryCount={data.unresolved.length} contextLabel="Unresolved" editOnSelect selectKind="unresolved"
            manualPlaylists={playlists.filter((p) => p.kind !== "dynamic")}
          />
        </>
      )}
    </div>
  );
}
