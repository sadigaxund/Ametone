import { canDeleteOriginals } from "../phone/deleteOriginals";
import { DeleteAfterSwitch } from "../phone/DeleteAfterSwitch";
import { SetupBanner } from "@/features/settings/SetupPrompt";
import { ChooseFolder, FolderDrop } from "@/features/library/folderImport";
import { useServerSaveMode } from "@/app/configStore";
import { FileDrop } from "my-you-eye";
import { AUDIO_ACCEPT, toastRejected } from "@/util/audioAccept";
import { useSource } from "@/stores/downloadSource";
import { useMediaQuery } from "@/util/useMediaQuery";
import { SourceSearchCard } from "./SourceSearchCard";
import { ImportCard } from "./ImportCard";
import { openDropped, PageDrop } from "./PageDrop";

/** Import on a computer: Search when the server has a source plugin, then Files (drop zone, Choose Folder, Delete After
 *  Import). The phone's twin is phone/PhoneSourcePanel.tsx. */
export function SourcePanel() {
  const library = useServerSaveMode(); // a whole folder goes straight into the library
  const busy = useSource((s) => s.busy);
  const dropHidden = useSource((s) => s.dropHidden);
  const touch = useMediaQuery("(hover: none)");
  const filesInfo = library
    ? "One file opens here for its details and effects. With several files or a folder, you choose what happens next. Lossless files stay lossless."
    : "The file opens here for its details and effects, then is saved to your library. Lossless files stay lossless.";
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
      {!dropHidden && <PageDrop library={library} />}
      <SetupBanner />
      {/* Search above Files: a search hides Files (until its field is emptied), and with Files on top the search card jumped
          up the page each time. */}
      <SourceSearchCard />
      {!dropHidden && (
        <ImportCard title="Files" info={filesInfo}>
          <FolderDrop off={!library}>
            {/* A 2:1 box (lost in the rebuild, back, IMP-65). */}
            <FileDrop
              size="sm"
              className="aspect-[2/1] h-auto"
              accept={AUDIO_ACCEPT}
              multiple={library}
              busy={busy}
              busyLabel="Uploading…"
              aria-label="Drop audio files here, or browse"
              label={touch ? "Tap to choose files" : undefined}
              hint={library ? "One file opens here. With several files or a folder, you choose what happens next." : "Lossless files stay lossless."}
              // One file opens here to edit; several (or a folder) ask: Add, Review, Review Later.
              onDrop={(files) => openDropped(files, library)}
              onReject={(r) => toastRejected(r)}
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
