import { desktop } from "@/app/desktop";
import { useImportPrefs } from "@/stores/importPrefs";
import { canDeleteOriginals } from "../phone/deleteOriginals";
import { DeleteAfterSwitch } from "../phone/DeleteAfterSwitch";
import { SetupBanner } from "@/features/settings/SetupPrompt";
import { useEffect, useRef } from "react";
import { ChooseFolder, FolderDrop, importPicked } from "@/features/library/folderImport";
import { useServerSaveMode } from "@/app/configStore";
import { Button, FileDrop, FormField, Input, SegmentedControl } from "my-you-eye";
import { ArrowRight } from "lucide-react";
import { toastError } from "@/app/toast";
import { useConfig } from "@/app/configStore";
import { APP_BUILD } from "@/app/appBuild";
import { AUDIO_ACCEPT, rejectMessage } from "@/util/audioAccept";
import { useSource } from "@/stores/downloadSource";
import { submitSearch, uploadLocalFile } from "./actions";
import { SearchResults } from "./SearchResults";

/**
 * Import (docs/next-round-design.md, mock 8): the file drop zone always; a link and search box above it only when
 * the server has a source plugin, with one chip per source when there are two or more.
 */
export function SourcePanel() {
  const library = useServerSaveMode(); // a whole folder goes straight into the library
  const urlText = useSource((s) => s.urlText);
  const busy = useSource((s) => s.busy);
  const dropHidden = useSource((s) => s.dropHidden);
  const focusRequest = useSource((s) => s.focusRequest);
  const picked = useSource((s) => s.searchSource);
  const patch = useSource((s) => s.patch);
  const offered = useConfig((s) => s.config?.sources);
  const sources = (APP_BUILD ? undefined : offered) ?? []; // the app build is files only
  const input = useRef<HTMLInputElement>(null);
  const current = sources.find((s) => s.id === picked) ?? sources[0];
  const canSearch = sources.some((s) => s.search);

  // New: bring the focus back to the entry field.
  useEffect(() => {
    if (!focusRequest) return;
    input.current?.focus();
    patch({ focusRequest: false });
  }, [focusRequest, patch]);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
      <SetupBanner />
      {current && (
        <>
          <FormField label={canSearch ? "Link or Search Terms" : "Link"}>
            <Input
              ref={input}
              placeholder={current.hint || "Paste a link"}
              autoComplete="off"
              value={urlText}
              onChange={(e) => patch({ urlText: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submitSearch();
                }
              }}
              // Find lives in the field (owner, 2026-12-04: F3's look, shown whenever there is text): Enter does the same.
              // The slot is always there and only the button hides: adding the slot later rebuilds the input, which
              // dropped the focus after the first letter.
              trailing={
                <span className="flex" hidden={!(urlText.trim() || busy)}>
                  <Button type="button" variant="secondary" size="icon-sm" loading={busy} aria-label={canSearch ? "Find" : "Open link"} onClick={submitSearch}>
                    <ArrowRight aria-hidden />
                  </Button>
                </span>
              }
            />
          </FormField>
          {sources.length > 1 && (
            <SegmentedControl
              size="sm" aria-label="Source" value={current.id} onValueChange={(searchSource) => patch({ searchSource })}
              options={sources.map((s) => ({ value: s.id, label: s.name }))}
            />
          )}
        </>
      )}
      {!dropHidden && (
        <div className="relative">
        <FolderDrop off={!library}>
        <FileDrop
          size="sm"
          className="aspect-[2/1] h-auto"
          accept={AUDIO_ACCEPT}
          multiple={library}
          busy={busy}
          busyLabel="Uploading…"
          aria-label="Drop audio files here, or browse"
          hint={current ? "Or use an audio file from this device. Lossless files stay lossless." : library ? "Drop an audio file to tag it, add effects and save it. Several files or a folder go straight into your library." : "Drop an audio file to tag it, add effects and save it to your library. Lossless files stay lossless."}

          // One file opens here to edit; several (or a folder) go straight into the library (docs/plan.md 15.3).
          onDrop={(files) => {
            if (files.length > 1) return void importPicked(files.map((file) => ({ file, path: file.name })));
            useImportPrefs.setState({ origin: [desktop?.pathForFile?.(files[0]!) ?? ""] }); // the desktop app can delete it later
            void uploadLocalFile(files[0]);
          }}
          onReject={(r) => toastError(rejectMessage(r))}
        />
        </FolderDrop>
        {library && <div className="absolute bottom-3 right-3 flex items-center gap-3">{canDeleteOriginals() && <DeleteAfterSwitch />}<ChooseFolder after="library" /></div>}
        </div>
      )}
      <SearchResults />
    </div>
  );
}
