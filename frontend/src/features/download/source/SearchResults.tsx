import { useMemo } from "react";
import { ScrollArea } from "my-you-eye";
import { useSource } from "@/stores/downloadSource";
import { TrackListSkeleton } from "@/features/library/TrackList";
import type { SelectionContext } from "@/stores/selection";
import { formatResultDuration } from "../format";
import { ResultRow } from "../ResultRow";
import { runSearch } from "./actions";
import { canImportLinks, linkRowId, type LinkRow } from "./importLinks";

/** A source plugin's results, in This Phone's row: a tap opens one like a pasted link, several are imported together
 *  (importLinks.ts). */
export function SearchResults() {
  const results = useSource((s) => s.results);
  const listing = useSource((s) => s.listing);
  const noResults = useSource((s) => s.noResults);
  const rows: LinkRow[] = useMemo(() => results.map((r) => ({ ...r, id: linkRowId(r) })), [results]);
  if (listing) return <TrackListSkeleton />;
  if (noResults && !rows.length) return <p className="m-0 text-sm text-muted">No results for “{noResults}”</p>;
  if (rows.length === 0) return null;
  const ctx: SelectionContext | null = canImportLinks() ? { kind: "results", list: rows, inPlaylistId: null, manualPlaylists: [] } : null;
  return (
    <ScrollArea className="max-h-[60vh] min-w-0">
      <div role="list" aria-label="Search results" className="flex min-w-0 flex-col">
        {rows.map((r, i) => (
          <ResultRow
            key={r.id} item={r} index={i} ctx={ctx} cover={r.thumbnail || null}
            title={r.title || r.video_id} subtitle={r.author} length={formatResultDuration(r.duration)}
            onOpen={() => void runSearch(r.url)}
          />
        ))}
      </div>
    </ScrollArea>
  );
}
