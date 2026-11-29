import { SetupBanner } from "@/features/settings/SetupPrompt";
import { useEffect, useRef } from "react";
import { Button, FileDrop, FormField, Input } from "my-you-eye";
import { Search } from "lucide-react";
import { toastError } from "@/app/toast";
import { AUDIO_ACCEPT, rejectMessage } from "@/util/audioAccept";
import { useSource } from "@/stores/downloadSource";
import { submitSearch, uploadLocalFile } from "./actions";
import { SearchResults } from "./SearchResults";

/** URL / search-terms input, local-file drop zone and keyword-search results. */
export function SourcePanel() {
  const urlText = useSource((s) => s.urlText);
  const busy = useSource((s) => s.busy);
  const dropHidden = useSource((s) => s.dropHidden);
  const focusRequest = useSource((s) => s.focusRequest);
  const patch = useSource((s) => s.patch);
  const input = useRef<HTMLInputElement>(null);

  // New: bring the focus back to the entry field.
  useEffect(() => {
    if (!focusRequest) return;
    input.current?.focus();
    patch({ focusRequest: false });
  }, [focusRequest, patch]);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
      <SetupBanner />
      <FormField label="YouTube URL or search terms">
        <Input
          ref={input}
          placeholder="Paste YouTube URL here..."
          autoComplete="off"
          value={urlText}
          onChange={(e) => patch({ urlText: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submitSearch();
            }
          }}
        />
      </FormField>
      <Button type="button" loading={busy} onClick={submitSearch}>
        <Search aria-hidden /> Search
      </Button>
      {!dropHidden && (
        <FileDrop
          size="sm"
          className="aspect-[2/1] h-auto"
          accept={AUDIO_ACCEPT}
          multiple={false}
          busy={busy}
          busyLabel="Uploading…"
          aria-label="Drop an audio file here, or browse"
          hint="Use a local audio file instead of YouTube. Lossless sources stay lossless."
          onDrop={(files) => void uploadLocalFile(files[0])}
          onReject={(r) => toastError(rejectMessage(r))}
        />
      )}
      <SearchResults />
    </div>
  );
}
