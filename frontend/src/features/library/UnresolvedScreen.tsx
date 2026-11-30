import { useState } from "react";
import { CircleCheck } from "lucide-react";
import { EmptyState, FileDrop } from "my-you-eye";
import { importFiles } from "@/api";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { AUDIO_ACCEPT, rejectMessage } from "@/util/audioAccept";
import { libraryKey, useLibrary, usePlaylists } from "./data";
import { LibraryToolbar } from "./LibraryToolbar";
import { TrackList, TrackListSkeleton } from "./TrackList";
import { useVisible } from "./useVisible";

/** Batch-ingest files straight into the library as unresolved tracks (`POST /library/import`). */
async function importAndReport(files: File[], setBusy: (b: boolean) => void) {
  setBusy(true);
  try {
    const data = await importFiles(files);
    const n = data.imported?.length ?? 0;
    const bad = data.errors?.length ?? 0;
    toastInfo(`Imported ${n} file${n === 1 ? "" : "s"}${bad ? `, ${bad} failed` : ""}`);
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
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h2 className="m-0 font-display text-lg font-bold">Unresolved Tracks</h2>
      <FileDrop
        size="sm"
        multiple
        accept={AUDIO_ACCEPT}
        busy={busy}
        busyLabel="Importing…"
        aria-label="Drop audio files here, or browse"
        hint="Drop audio files to import them. Each waits here until you open it and save its metadata."
        onDrop={(files) => void importAndReport(files, setBusy)}
        onReject={(r) => toastError(rejectMessage(r))}
      />
      {data.status === "pending" ? (
        <TrackListSkeleton />
      ) : data.unresolved.length === 0 ? (
        <EmptyState
          icon={<CircleCheck aria-hidden />}
          title="No unresolved tracks"
          description="Imported or discovered files without metadata show up here."
        />
      ) : (
        <>
          <LibraryToolbar items={data.unresolved} v={v} manualPlaylist={false} />
          <TrackList
            v={v} libraryCount={data.unresolved.length} contextLabel="Unresolved" editOnSelect
            manualPlaylists={playlists.filter((p) => p.kind !== "dynamic")}
          />
        </>
      )}
    </div>
  );
}
