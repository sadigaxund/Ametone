import { canDeleteOriginals } from "../phone/deleteOriginals";
import { DeleteAfterSwitch } from "../phone/DeleteAfterSwitch";
import { SetupBanner } from "@/features/settings/SetupPrompt";
import { ChooseFolder, FolderDrop } from "@/features/library/folderImport";
import { useServerSaveMode } from "@/app/configStore";
import { FileDrop } from "my-you-eye";
import { toastError } from "@/app/toast";
import { AUDIO_ACCEPT, rejectMessage } from "@/util/audioAccept";
import { useSource } from "@/stores/downloadSource";
import { SourceSearchCard } from "./SourceSearchCard";
import { ImportCard } from "./ImportCard";
import { openDropped, PageDrop } from "./PageDrop";

/**
 * Import (owner, 2026-12-06, mock A https://claude.ai/artifact/QrnnZPcPubsr2YfEe6xWj1): a Files card on top (the drop
 * zone, Choose Folder, Delete After Import) and a Search card under it when the server has a source plugin (link or
 * words, one choice per source when there are two or more, the results inside it). The phone has the same two cards
 * (phone/PhoneSourcePanel.tsx).
 */
export function SourcePanel() {
  const library = useServerSaveMode(); // a whole folder goes straight into the library
  const busy = useSource((s) => s.busy);
  const dropHidden = useSource((s) => s.dropHidden);
  const filesInfo = library
    ? "One file opens here for its details and effects; several files or a folder go straight into your library. Lossless files stay lossless."
    : "The file opens here for its details and effects, then is saved to your library. Lossless files stay lossless.";
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
      {!dropHidden && <PageDrop library={library} />}
      <SetupBanner />
      {/* Search above Files (owner, 2026-12-08): a search hides Files, and with Files on top the search card jumped
          up the page each time. */}
      <SourceSearchCard />
      {!dropHidden && (
        <ImportCard title="Files" info={filesInfo}>
          <FolderDrop off={!library}>
            {/* A 2:1 box (owner 2026-11-29; lost in the mock A rebuild, back 2026-12-10, IMP-65). */}
            <FileDrop
              size="sm"
              className="aspect-[2/1] h-auto"
              accept={AUDIO_ACCEPT}
              multiple={library}
              busy={busy}
              busyLabel="Uploading…"
              aria-label="Drop audio files here, or browse"
              hint={library ? "One opens here; several files or a folder go straight into your library." : "Lossless files stay lossless."}
              // One file opens here to edit; several (or a folder) go straight into the library (docs/plan.md 15.3).
              onDrop={(files) => openDropped(files, library)}
              onReject={(r) => toastError(rejectMessage(r))}
            />
          </FolderDrop>
          {library && (
            <div className="flex flex-wrap items-center gap-3">
              <ChooseFolder after="library" />
              {canDeleteOriginals() && <DeleteAfterSwitch className="ml-auto" />}
            </div>
          )}
        </ImportCard>
      )}
    </div>
  );
}
