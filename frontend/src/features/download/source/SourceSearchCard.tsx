import { useEffect, useRef } from "react";
import { Button, Input, SegmentedControl } from "my-you-eye";
import { ArrowRight, Search as SearchIcon } from "lucide-react";
import { useConfig } from "@/app/configStore";
import { phonePlugin } from "@/api/local/native";
import { useSource } from "@/stores/downloadSource";
import { submitSearch } from "./actions";
import { SearchResults } from "./SearchResults";
import { ImportCard } from "./ImportCard";
import { PHONE_INFO, PHONE_SOURCE, usePhoneSearch } from "../phone/usePhoneSearch";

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
  // The Android app's This Phone is one more entry of the picker (docs/plan.md 32): the first, and the one selected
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
        onChange={(e) => patch({ urlText: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submitSearch();
          }
        }}
        // Find lives in the field (owner, 2026-12-04: F3's look, shown whenever there is text): Enter does the same.
        trailing={
          urlText.trim() || busy ? (
            <Button type="button" variant="secondary" size="icon-sm" loading={busy} aria-label={canSearch ? "Find" : "Open link"} onClick={submitSearch}>
              <ArrowRight aria-hidden />
            </Button>
          ) : null
        }
      />}
      {entries.length > 1 && (
        // Every source at its full name, the card's width on a phone; the row scrolls sideways with faded edges when they
        // do not fit (owner, 2026-12-09 and 2026-12-12). The control scrolls itself: in a ScrollArea it shrank to the
        // card's width and cut the names instead.
        <SegmentedControl
          size="sm" scrollable fade aria-label="Source" value={onPhone ? PHONE_SOURCE : current!.id} onValueChange={(searchSource) => patch({ searchSource })}
          options={entries.map((s) => ({ value: s.id, label: s.name }))} className="self-start max-sm:w-full max-sm:[&>button]:grow"
        />
      )}
      {onPhone ? phone.below : <SearchResults />}
    </ImportCard>
  );
}
