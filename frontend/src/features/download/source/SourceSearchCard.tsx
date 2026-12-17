import { useEffect, useRef } from "react";
import { Button, Input, SegmentedControl } from "my-you-eye";
import { ArrowRight, Search as SearchIcon } from "lucide-react";
import { useConfig } from "@/app/configStore";
import { phonePlugin } from "@/api/local/native";
import { useSource } from "@/stores/downloadSource";
import { submitSearch, typeSearch } from "./search";
import { SearchResults } from "./SearchResults";
import { ImportCard } from "./ImportCard";
import { PHONE_INFO, PHONE_SOURCE, usePhoneSearch } from "../phone/usePhoneSearch";

/** Import's Search card: a link or words, one chip per source when there are several, the results inside it. Nothing when
 *  there is no source. */
export function SourceSearchCard() {
  const urlText = useSource((s) => s.urlText);
  const busy = useSource((s) => s.busy);
  const focusRequest = useSource((s) => s.focusRequest);
  const picked = useSource((s) => s.searchSource);
  const patch = useSource((s) => s.patch);
  const sources = useConfig((s) => s.config?.sources) ?? [];
  const input = useRef<HTMLInputElement>(null);
  // The Android app's This Phone is one more entry of the picker: the first, and the one selected
  // until another is picked (IMP-72).
  const onPhone = !!phonePlugin() && !sources.some((s) => s.id === picked);
  const phone = usePhoneSearch(onPhone);
  const entries = [...(phone.available ? [{ id: PHONE_SOURCE, name: "This Phone" }] : []), ...sources.map((s) => ({ id: s.id, name: s.name }))];
  const current = onPhone ? undefined : sources.find((s) => s.id === picked) ?? sources[0];
  const canSearch = sources.some((s) => s.search);

  // New: bring the focus back to the entry field.
  useEffect(() => {
    if (!focusRequest) return;
    input.current?.focus();
    patch({ focusRequest: false });
  }, [focusRequest, patch]);

  if (!current && !onPhone) return null;
  return (
    <ImportCard
      title="Search"
      info={onPhone ? PHONE_INFO : canSearch ? "Paste a link, or type words to search the source. Picking a result opens it here." : "Paste a link to open it here."}
    >
      {onPhone ? phone.field : <Input
        ref={input}
        aria-label={canSearch ? "Link or search terms" : "Link"}
        placeholder={current?.hint || "Paste a link"}
        autoComplete="off"
        value={urlText}
        leading={<SearchIcon aria-hidden className="size-4 text-muted" />}
        onChange={(e) => typeSearch(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submitSearch();
          }
        }}
        // Find lives in the field: Enter does the same.
        trailing={
          urlText.trim() || busy ? (
            <Button type="button" variant="secondary" size="icon-sm" loading={busy} aria-label={canSearch ? "Find" : "Open link"} onClick={submitSearch}>
              <ArrowRight aria-hidden />
            </Button>
          ) : null
        }
      />}
      {entries.length > 1 && (
        // The control scrolls itself: inside a ScrollArea it shrank to the card's width and cut the names.
        <SegmentedControl
          size="sm" scrollable fade aria-label="Source" value={onPhone ? PHONE_SOURCE : current!.id} onValueChange={(searchSource) => patch({ searchSource })}
          options={entries.map((s) => ({ value: s.id, label: s.name }))} className="self-start max-sm:w-full max-sm:[&>button]:grow"
        />
      )}
      {onPhone ? phone.below : <SearchResults />}
    </ImportCard>
  );
}
