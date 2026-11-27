import { useEffect, useRef } from "react";
import { Button, FileDrop, FormField, Input, Spinner } from "my-you-eye";
import { Search } from "lucide-react";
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
        <div className="flex min-w-0 flex-col gap-2">
          <FileDrop
            size="sm"
            accept="audio/*"
            multiple={false}
            disabled={busy}
            aria-label="Drop an audio file here, or browse"
            onDrop={(files) => void uploadLocalFile(files[0])}
          />
          <p className="flex items-center justify-center gap-2 text-center text-xs text-muted">
            {busy && <Spinner size="sm" />}
            Use a local audio file instead of YouTube. Lossless sources stay lossless.
          </p>
        </div>
      )}
      <SearchResults />
    </div>
  );
}
