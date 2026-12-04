import { useState } from "react";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { isPhoneLibrary } from "@/api/server";
import { ListHeader } from "./ListHeader";
import { useCrumbs } from "./crumbs";
import { useListStats } from "./listMeta";
import { EmptyState, FileDrop } from "my-you-eye";
import { importFiles } from "@/api";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { AUDIO_ACCEPT, rejectMessage } from "@/util/audioAccept";
import { libraryKey, useLibrary, usePlaylists } from "./data";
import { LibraryToolbar } from "./LibraryToolbar";
import { TrackList, TrackListSkeleton } from "./TrackList";
import { useVisible } from "./useVisible";
import { ChooseFolder, FolderDrop } from "./folderImport";

/** Batch-ingest files straight into the library as unresolved tracks (`POST /library/import`). */
async function importAndReport(files: File[], setBusy: (b: boolean) => void) {
  setBusy(true);
  try {
    const data = await importFiles(files);
    const n = data.imported?.length ?? 0;
    const bad = data.errors?.length ?? 0;
    const same = data.already?.length ?? 0;
    toastInfo(`Imported ${n} file${n === 1 ? "" : "s"}${bad ? `, ${bad} failed` : ""}`, same ? `${same} already in the library, not copied again.` : undefined);
    await queryClient.invalidateQueries({ queryKey: libraryKey });
  } catch (e) {
    toastError(`Import failed: ${e instanceof Error ? e.message : "import failed"}`);
  } finally {
    setBusy(false);
  }
}

/** `#/library/unresolved`: import drop zone + the stubs waiting to be resolved in the editor. */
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
      {/* On the phone, files come from its folders (no import here): the list header instead of the drop zone. */}
      {phone && (
        <ListHeader crumbs={[library]} kind="Built-in" title="Unresolved" sub="Files without a title or artist tag. Saving their details moves them into Browse."
          stats={stats} cover={null} fallbackIcon={<TriangleAlert aria-hidden />} tracks={v.visible} />
      )}
      {/* Takes the list header card's place and height (U1 with its stat cards: 260 px narrow, 256 px from 32rem), so
          the toolbar and the list sit exactly where they do in every other list. */}
      {!phone && (
      <div className="@container relative min-w-0">
        <FolderDrop onBusy={setBusy}>
        <FileDrop
          className="h-[calc(16rem+4px)] @lg:h-64"
          size="sm"
          multiple
          accept={AUDIO_ACCEPT}
          busy={busy}
          busyLabel="Importing…"
          aria-label="Drop audio files here, or browse"
          hint="Drop audio files or whole folders. Tagged files are ready at once; the rest wait here for their details."
          onDrop={(files) => void importAndReport(files, setBusy)}
          onReject={(r) => toastError(rejectMessage(r))}
        />
        </FolderDrop>
        <div className="absolute bottom-3 right-3"><ChooseFolder /></div>
      </div>
      )}
      {data.status === "pending" ? (
        <TrackListSkeleton />
      ) : data.unresolved.length === 0 ? (
        <EmptyState
          icon={<CircleCheck aria-hidden />}
          title="No unresolved tracks"
          description={phone ? "Files without a title or artist tag show up here." : "Imported or discovered files without metadata show up here."}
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
