import { ScrollArea } from "my-you-eye";
import { MediaRow } from "@/components/local";
import { useSource } from "@/stores/downloadSource";
import { formatResultDuration } from "../format";
import { runSearch } from "./actions";

/** YouTube keyword-search results; a row resolves that video like a pasted URL. */
export function SearchResults() {
  const results = useSource((s) => s.results);
  if (results.length === 0) return null;
  return (
    <ScrollArea className="max-h-[60vh] min-w-0">
      <ul aria-label="Search results" className="flex min-w-0 flex-col gap-1">
        {results.map((r) => (
          <li key={r.video_id} className="min-w-0">
            <MediaRow
              title={r.title || r.video_id}
              subtitle={[r.author, formatResultDuration(r.duration)].filter(Boolean).join("  ·  ")}
              cover={r.thumbnail}
              onSelect={() => void runSearch(r.url)}
            />
          </li>
        ))}
      </ul>
    </ScrollArea>
  );
}
