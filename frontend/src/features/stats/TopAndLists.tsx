import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { IdList, Stats, TopRow } from "@/api";
import { StoryIcon } from "./stories/look";
import { openStatsList } from "./statsList";
import { Box, fmtLong } from "./parts";

type TopKind = "tracks" | "artists" | "albums" | "genres";
const KINDS: { id: TopKind; label: string }[] = [
  { id: "tracks", label: "Tracks" }, { id: "artists", label: "Artists" }, { id: "albums", label: "Albums" }, { id: "genres", label: "Genres" },
];
const ROW = "h-[3.25rem]"; // 44 px tiles 8 px apart (mock); Top and Lists rows share their centres and the cards their height

/** Top five by time listened in the range; the rank sits on the card's left edge, centred on title + bar. */
export function TopCard({ top }: { top: Stats["top"] }) {
  const [kind, setKind] = useState<TopKind>("tracks");
  const rows: TopRow[] = top[kind];
  const max = Math.max(1, ...rows.map((r) => r.seconds));
  return (
    <Box
      title="Top"
      right={
        <span className="flex gap-0.5 text-xs" role="tablist" aria-label="Top of">
          {KINDS.map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} onClick={() => setKind(k.id)}
              className={`cursor-pointer rounded-ui-sm px-2.25 py-1 ${kind === k.id ? "bg-secondary text-fg" : "text-muted hover:text-fg"}`}>
              {k.label}
            </button>
          ))}
        </span>
      }
    >
      {rows.length === 0 && <p className="m-0 py-4 text-sm text-muted">Nothing played in this range yet.</p>}
      {rows.map((r, i) => (
        // pe-2.25 = the tabs' inner padding: bars and values end exactly where the word "Genres" ends.
        <div key={r.name + i} className={`grid ${ROW} grid-cols-[0.75rem_minmax(0,1fr)_auto] grid-rows-[auto_0.375rem] content-center items-center gap-x-2.5 gap-y-1.25 pe-2.25 text-[0.8125rem]`}>
          <span className="row-span-2 text-muted tabular-nums">{i + 1}</span>
          <span className="truncate">{r.name}{r.sub && <span className="text-xs text-muted"> · {r.sub}</span>}</span>
          <span className="text-xs whitespace-nowrap text-muted tabular-nums">{fmtLong(r.seconds)} · {r.plays} plays</span>
          <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-secondary"><i className="block h-full rounded-full bg-primary" style={{ width: `${(r.seconds / max) * 100}%` }} /></span>
        </div>
      ))}
    </Box>
  );
}

/** Lists that open in the Library: icon, number, label in fixed columns. */
export function ListsCard({ lists }: { lists: IdList[] }) {
  return (
    <Box title="Lists">
      <div className="flex flex-col">
        {lists.map((l) => {
                  return (
            <div key={l.key} className={`flex ${ROW} items-center`}>
              <button
                type="button" disabled={l.count === 0}
                onClick={() => openStatsList({ title: l.label.replace(/\b\w/g, (c) => c.toUpperCase()), icon: l.key, ids: l.ids, detail: l.label })}
                className="grid h-11 w-full cursor-pointer grid-cols-[1.375rem_2.125rem_minmax(0,1fr)_1rem] items-center gap-2.5 rounded-ui bg-secondary px-2.5 text-start text-[0.8125rem] hover:bg-surface-hover disabled:cursor-default disabled:opacity-60"
              >
                <StoryIcon name={l.key} className="size-4 justify-self-center text-muted" />
                <span className="text-right text-lg/none font-extrabold tabular-nums">{l.count}</span>
                <span className="truncate">{l.label}</span>
                <ChevronRight aria-hidden className="size-4 text-muted" />
              </button>
            </div>
          );
        })}
      </div>
    </Box>
  );
}
