import { SharedSummary } from "@/features/share/SharedSummary";
import { useQuery } from "@tanstack/react-query";
import { SegmentedControl, Skeleton } from "my-you-eye";
import { useRemembered } from "./remember";
import { keepReport, lastReport } from "./lastReport";
import { getStats, statsKey, type StatsRange } from "@/api";
import { useLibrary } from "@/features/library/data";
import { CalendarHeatmap, WeekHours } from "./Heatmaps";
import { LibraryStats } from "./LibraryStats";
import { Clock, Flame, Music, Play } from "lucide-react";
import { StatTile, type StatTileChange } from "@/components/local/StatTile";
import { fmtListen, SectionHead, TileBar } from "./parts";
import { StatsNotice } from "./StatsNotice";
import { StorageStats } from "./StorageStats";
import { StoryGallery } from "./stories/StoryGallery";
import { ListsCard, TopCard } from "./TopAndLists";

const RANGES = [
  { value: "week" as const, label: "Week" },
  { value: "month" as const, label: "Month" },
  { value: "year" as const, label: "Year" },
  { value: "all" as const, label: "All" },
];
const PREV = { week: "vs last week", month: "vs last month", year: "vs last year", all: "" } as const;

function change(now: number, before: number | null, fmt: (n: number) => string, range: StatsRange): StatTileChange | null {
  if (before == null || range === "all") return null;
  const d = now - before;
  return { value: fmt(Math.abs(d)), direction: d > 0 ? "up" : d < 0 ? "down" : "flat", label: PREV[range] };
}

/** `#/stats`: today's stories, then Listening (by range), Library and Storage and speed. */
export function StatsView() {
  const [range, setRange] = useRemembered<StatsRange>("range", "month", ["week", "month", "year", "all"]);
  // The last report on this device shows at once; marked old (updated at 0), so the server's replaces it at once.
  const { data, isPending, isError } = useQuery({
    queryKey: statsKey(range),
    queryFn: async () => { const d = await getStats(range); keepReport(range, d); return d; },
    initialData: () => lastReport(range),
    initialDataUpdatedAt: 0,
    placeholderData: (prev) => prev,
  });
  const { items } = useLibrary();
  if (isError) return <p className="text-sm text-muted">Stats are not available. Restart the server after updating.</p>;
  if (isPending || !data) return <Skeleton shape="rect" height="20rem" />;
  const l = data.listening;
  const playable = items.filter((it) => !it.unresolved);
  return (
    <div className="mx-auto flex min-w-0 max-w-5xl flex-col gap-3.5 pb-8">
      <StatsNotice notice={data.notice} />
      <StoryGallery stories={data.stories} />
      <SectionHead title="Listening">
        <div className="w-72 max-sm:w-full">
          <SegmentedControl<StatsRange> size="sm" fullWidth aria-label="Range" options={RANGES} value={range} onValueChange={setRange} />
        </div>
      </SectionHead>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {/* Without a change to show (All, or nothing before), each still has a third line so the row lines up. */}
        <StatTile label="Time Listened" value={fmtListen(l.seconds)} icon={<Clock />}
          change={change(l.seconds, l.prev_seconds, (n) => fmtListen(n).replace(/ 00 m$/, ""), range)}
          detail={<>Over <b>{l.plays}</b> play{l.plays === 1 ? "" : "s"}</>} />
        <StatTile label="Plays" value={String(l.plays)} icon={<Play />} change={change(l.plays, l.prev_plays, String, range)}
          detail={<><b>{l.plays ? fmtListen(l.seconds / l.plays) : "0 m"}</b> per play</>} />
        <StatTile label="Streak" value={`${l.streak} day${l.streak === 1 ? "" : "s"}`} icon={<Flame />}
          detail={<>Best: <b>{l.best_streak} day{l.best_streak === 1 ? "" : "s"}</b></>} />
        <StatTile label="Different Tracks" value={String(l.tracks)} icon={<Music />} detail={<>of <b>{playable.length}</b> in the library</>}
          footer={<TileBar label="Different Tracks Heard" parts={[{ label: "Heard", value: playable.length ? l.tracks / playable.length : 0 }]} />} />
      </div>
      <CalendarHeatmap calendar={data.calendar} />
      <WeekHours hours={data.hours} />
      <div className="grid gap-3.5 md:grid-cols-2">
        <TopCard top={data.top} items={playable} range={range} />
        <ListsCard lists={data.lists} ambience={data.ambience} />
      </div>
      <div className="mt-2" />
      <LibraryStats lib={data.library} items={playable} />
      <div className="mt-2" />
      <StorageStats st={data.storage} />
      <SharedSummary range={range} items={playable} />
    </div>
  );
}
