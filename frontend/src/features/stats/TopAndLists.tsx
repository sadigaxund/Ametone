import { useRemembered } from "./remember";
import { AudioLines, ChevronRight, Music } from "lucide-react";
import { Image } from "my-you-eye";
import { coverUrl, type IdList, type LibraryItem, type Stats, type StatsRange, type TopRow } from "@/api";
import { useFacetCovers } from "@/features/library/browse/useFacetCovers";
import { mixById } from "@/features/ambient/mixes";
import { useIsMobile } from "@/util/useMediaQuery";
import { StoryIcon } from "./stories/look";
import { openStatsList } from "./statsList";
import { Box, fmtLong } from "./parts";

type TopKind = "tracks" | "artists" | "albums" | "genres";
const KINDS: { id: TopKind; label: string }[] = [
  { id: "tracks", label: "Tracks" }, { id: "artists", label: "Artists" }, { id: "albums", label: "Albums" }, { id: "genres", label: "Genres" },
];
const ROW = "h-[3.25rem]"; // 44 px tiles 8 px apart (mock); Top and Lists rows share their centres and the cards their height

const FIELD: Record<TopKind, string> = { tracks: "", artists: "artist", albums: "album", genres: "genre" };
const RANGE_LABEL: Record<StatsRange, string> = { week: "This Week", month: "This Month", year: "This Year", all: "All Time" };
const valuesOf = (it: LibraryItem, field: string) => (field === "album" ? (it.albums?.length ? it.albums : [it.album]) : field === "artist" ? it.artists : it.genres) ?? [];

/**
 * Top five by time listened in the range (mock D, 2026-12-02): number one large with its cover, two to five as a
 * compact list with the time. Hero 5.5rem + four 2.6875rem rows = the Lists card's five 3.25rem rows.
 */
export function TopCard({ top, items, range }: { top: Stats["top"]; items: LibraryItem[]; range: StatsRange }) {
  const [kind, setKind] = useRemembered<TopKind>("top", "tracks", ["tracks", "artists", "albums", "genres"]);
  const { cover } = useFacetCovers();
  const mobile = useIsMobile();
  const rows: TopRow[] = top[kind];
  const first = rows[0];
  // #1's picture: the track's cover, else the group's custom cover or its first track's (as in Browse).
  let art: string | null = null;
  if (first && kind === "tracks") {
    const it = items.find((x) => x.id === first.id);
    art = it ? coverUrl(it.id, it.updated_at, 96) : null;
  } else if (first) {
    const it = items.find((x) => valuesOf(x, FIELD[kind]).includes(first.name));
    art = it ? cover(FIELD[kind], { value: first.name, coverId: it.id, updated: it.updated_at }) : null;
  }
  const round = kind === "artists";
  return (
    <Box
      title="Top"
      note={mobile ? undefined : "By time listened"} // a phone needs the room for the tabs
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
      {!first && <p className="m-0 py-4 text-sm text-muted">Nothing played in this range yet.</p>}
      {first && (
        <div className="grid h-[5.5rem] grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3.5">
          <Image src={art ?? undefined} alt="" aspect="square" fit="cover" radius={round ? "full" : "md"} fallback={<Music aria-hidden className="size-1/3" />} className="size-18" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[0.6875rem] font-semibold tracking-wider text-primary uppercase">#1 {RANGE_LABEL[range]}</span>
            <span className="truncate text-base font-bold">{first.name}</span>
            <span className="truncate text-xs text-muted tabular-nums">
              {first.sub ? `${first.sub} · ` : ""}{fmtLong(first.seconds)} · {first.plays} play{first.plays === 1 ? "" : "s"}
            </span>
          </span>
        </div>
      )}
      {rows.slice(1).map((r, i) => (
        <div key={r.name + i} className="grid h-[2.6875rem] grid-cols-[0.75rem_minmax(0,1fr)_auto] items-center gap-x-2.5 border-t border-border-subtle text-[0.8125rem]">
          <span className="text-muted tabular-nums">{i + 2}</span>
          <span className="truncate">{r.name}{r.sub && <span className="text-xs text-muted"> · {r.sub}</span>}</span>
          <span className="text-xs whitespace-nowrap text-muted tabular-nums" title={`${r.plays} play${r.plays === 1 ? "" : "s"}`}>{fmtLong(r.seconds)}</span>
        </div>
      ))}
    </Box>
  );
}

/** Lists that open in the Library: icon, number, label in fixed columns. */
/** What each list holds, under its name in the list header (rules in stats_report._lists). */
const LIST_DETAIL: Record<string, string> = {
  forgotten: "Favorites not played in 90 days",
  never: "Never played yet",
  finished: "Played to the end 3+ times, never skipped",
  repeat: "5+ plays in the last 7 days",
};

export function ListsCard({ lists, ambience }: { lists: IdList[]; ambience?: Stats["ambience"] }) {
  // Phones show one column, nothing to keep level with: empty lists are left out, and the card goes when nothing is
  // left (owner, 2026-12-06). Wider screens keep every row, beside Top.
  const phone = useIsMobile();
  const shown = phone ? lists.filter((l) => l.count > 0) : lists;
  const heard = ambience && (!phone || ambience.seconds > 0) ? ambience : undefined;
  if (phone && !shown.length && !heard) return null;
  return (
    <Box title="Lists">
      <div className="flex flex-col">
        {shown.map((l) => {
                  return (
            <div key={l.key} className={`flex ${ROW} items-center`}>
              <button
                type="button" disabled={l.count === 0}
                onClick={() => openStatsList({ title: l.label.replace(/\b\w/g, (c) => c.toUpperCase()), icon: l.key, ids: l.ids, detail: LIST_DETAIL[l.key] ?? "", section: "Lists" })}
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
        {/* Background Sound heard in this range, in the row "Most skipped" had (user 2026-12-02). Not a list: no button. */}
        {heard && (
          <div className={`flex ${ROW} items-center`}>
            {/* Same icon and label columns as the lists above; the time is wide, so it ends the row. */}
            <div className="grid h-11 w-full grid-cols-[1.375rem_2.125rem_minmax(0,1fr)_auto] items-center gap-2.5 rounded-ui bg-secondary px-2.5 text-[0.8125rem]">
              <AudioLines aria-hidden className="size-4 justify-self-center text-muted" />
              <span aria-hidden />
              <span className="truncate">
                Ambience listened{heard.top_mix && mixById(heard.top_mix) ? <span className="text-muted"> · mostly {mixById(heard.top_mix)!.name}</span> : null}
              </span>
              <span className="whitespace-nowrap font-extrabold tabular-nums">{fmtLong(heard.seconds)}</span>
            </div>
          </div>
        )}
      </div>
    </Box>
  );
}
