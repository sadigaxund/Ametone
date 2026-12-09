import { useEffect, useRef } from "react";
import { Button, Input, ScrollArea, SegmentedControl } from "my-you-eye";
import { ArrowRight, Search as SearchIcon } from "lucide-react";
import { useConfig } from "@/app/configStore";
import { useSource } from "@/stores/downloadSource";
import { submitSearch } from "./actions";
import { SearchResults } from "./SearchResults";
import { ImportCard } from "./ImportCard";

/**
 * Import's Search card for the server's source plugins (link or words, one choice per source when there are two or
 * more, the results inside it). Nothing when the server has no source. The computer's Import (SourcePanel) and the
 * Android app's (phone/PhoneSourcePanel) both show it above their other cards: the app shows plugin sources too
 * (owner, 2026-12-08; the app ships no plugins and names only openly licensed ones).
 */
export function SourceSearchCard() {
  const urlText = useSource((s) => s.urlText);
  const busy = useSource((s) => s.busy);
  const focusRequest = useSource((s) => s.focusRequest);
  const picked = useSource((s) => s.searchSource);
  const patch = useSource((s) => s.patch);
  const sources = useConfig((s) => s.config?.sources) ?? [];
  const input = useRef<HTMLInputElement>(null);
  const current = sources.find((s) => s.id === picked) ?? sources[0];
  const canSearch = sources.some((s) => s.search);

  // New: bring the focus back to the entry field.
  useEffect(() => {
    if (!focusRequest) return;
    input.current?.focus();
    patch({ focusRequest: false });
  }, [focusRequest, patch]);

  if (!current) return null;
  return (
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
        // Every source at its full name: the row scrolls sideways with faded edges when they do not fit (owner,
        // 2026-12-09), like the Looks row, instead of cutting each name short.
        <ScrollArea orientation="horizontal" fade className="min-w-0">
          <SegmentedControl
            size="sm" aria-label="Source" value={current.id} onValueChange={(searchSource) => patch({ searchSource })}
            options={sources.map((s) => ({ value: s.id, label: s.name }))} className="w-max"
          />
        </ScrollArea>
      )}
      <SearchResults />
    </ImportCard>
  );
}
