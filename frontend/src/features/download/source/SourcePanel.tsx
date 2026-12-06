import { desktop } from "@/app/desktop";
import { useImportPrefs } from "@/stores/importPrefs";
import { canDeleteOriginals } from "../phone/deleteOriginals";
import { DeleteAfterSwitch } from "../phone/DeleteAfterSwitch";
import { SetupBanner } from "@/features/settings/SetupPrompt";
import { useEffect, useRef } from "react";
import { ChooseFolder, FolderDrop, importPicked } from "@/features/library/folderImport";
import { useServerSaveMode } from "@/app/configStore";
import { Button, FileDrop, Input, SegmentedControl } from "my-you-eye";
import { ArrowRight, Search as SearchIcon } from "lucide-react";
import { toastError } from "@/app/toast";
import { useConfig } from "@/app/configStore";
import { APP_BUILD } from "@/app/appBuild";
import { AUDIO_ACCEPT, rejectMessage } from "@/util/audioAccept";
import { useSource } from "@/stores/downloadSource";
import { submitSearch, uploadLocalFile } from "./actions";
import { SearchResults } from "./SearchResults";
import { ImportCard } from "./ImportCard";

/**
 * Import (owner, 2026-12-06, mock A https://claude.ai/artifact/QrnnZPcPubsr2YfEe6xWj1): a Files card on top (the drop
 * zone, Choose Folder, Delete After Import) and a Search card under it when the server has a source plugin (link or
 * words, one choice per source when there are two or more, the results inside it). The phone has the same two cards
 * (phone/PhoneSourcePanel.tsx).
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

  const filesInfo = library
    ? "One file opens here for its details and effects; several files or a folder go straight into your library. Lossless files stay lossless."
    : "The file opens here for its details and effects, then is saved to your library. Lossless files stay lossless.";
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
      <SetupBanner />
      {!dropHidden && (
        <ImportCard title="Files" info={filesInfo}>
          <FolderDrop off={!library}>
            <FileDrop
              size="sm"
              accept={AUDIO_ACCEPT}
              multiple={library}
              busy={busy}
              busyLabel="Uploading…"
              aria-label="Drop audio files here, or browse"
              hint={library ? "One opens here; several files or a folder go straight into your library." : "Lossless files stay lossless."}
              // One file opens here to edit; several (or a folder) go straight into the library (docs/plan.md 15.3).
              onDrop={(files) => {
                if (files.length > 1) return void importPicked(files.map((file) => ({ file, path: file.name })));
                useImportPrefs.setState({ origin: [desktop?.pathForFile?.(files[0]!) ?? ""] }); // the desktop app can delete it later
                void uploadLocalFile(files[0]);
              }}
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
      {current && (
        <ImportCard
          title="Search"
          info={canSearch ? "Paste a link, or type words to search the source. Picking a result opens it here." : "Paste a link to open it here."}
        >
          <Input
            ref={input}
            aria-label={canSearch ? "Link or search terms" : "Link"}
            placeholder={current.hint || "Paste a link"}
            autoComplete="off"
            value={urlText}
            leading={<SearchIcon aria-hidden className="size-4 text-muted" />}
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
          {sources.length > 1 && (
            <SegmentedControl
              size="sm" aria-label="Source" value={current.id} onValueChange={(searchSource) => patch({ searchSource })}
              options={sources.map((s) => ({ value: s.id, label: s.name }))}
            />
          )}
          <SearchResults />
        </ImportCard>
      )}
    </div>
  );
}
