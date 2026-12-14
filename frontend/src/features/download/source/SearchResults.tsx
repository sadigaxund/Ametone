import { useMemo } from "react";
import { ScrollArea } from "my-you-eye";
import { useSource } from "@/stores/downloadSource";
import type { SelectionContext } from "@/stores/selection";
import { formatResultDuration } from "../format";
import { ResultRow } from "../ResultRow";
import { runSearch } from "./actions";
import { canImportLinks, linkRowId, type LinkRow } from "./importLinks";

/**
 * Search results from a source plugin, in the same row as This Phone's (owner 2026-12-11): a tap opens the item like a
 * pasted link; several can be picked and imported with the three choices (`importLinks.ts`).
 */
export function SearchResults() {
  const results = useSource((s) => s.results);
  const rows: LinkRow[] = useMemo(() => results.map((r) => ({ ...r, id: linkRowId(r) })), [results]);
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
