import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SegmentedControl, Skeleton } from "my-you-eye";
import { getStats, statsKey, type StatsRange } from "@/api";
import { useLibrary } from "@/features/library/data";
import { CalendarHeatmap, WeekHours } from "./Heatmaps";
import { LibraryStats } from "./LibraryStats";
import { fmtListen, SectionHead, Tile } from "./parts";
import { StorageStats } from "./StorageStats";
import { StoryGallery } from "./stories/StoryGallery";
import { ListsCard, TopCard } from "./TopAndLists";

const RANGES = [
  { value: "week" as const, label: "Week" },
  { value: "month" as const, label: "Month" },
  { value: "year" as const, label: "Year" },
  { value: "all" as const, label: "All" },
];
const PREV = { week: "last week", month: "the month before", year: "last year", all: "" } as const;

function delta(now: number, before: number | null, fmt: (n: number) => string, range: StatsRange) {
  if (before == null || range === "all") return null;
  const d = now - before;
  return <><b>{d >= 0 ? "+" : "−"}{fmt(Math.abs(d))}</b> vs {PREV[range]}</>;
}

/** `#/stats`: today's stories, then Listening (by range), Library and Storage and speed. */
export function StatsView() {
  const [range, setRange] = useState<StatsRange>("month");
  const { data, isPending, isError } = useQuery({ queryKey: statsKey(range), queryFn: () => getStats(range), placeholderData: (prev) => prev });
  const { items } = useLibrary();
  if (isError) return <p className="text-sm text-muted">Stats are not available. Restart the server after updating.</p>;
  if (isPending || !data) return <Skeleton shape="rect" height="20rem" />;
  const l = data.listening;
  const playable = items.filter((it) => !it.unresolved);
  return (
    <div className="mx-auto flex min-w-0 max-w-5xl flex-col gap-3.5 pb-8">
      <StoryGallery stories={data.stories} />
      <SectionHead title="Listening">
        <div className="w-72 max-sm:w-full">
          <SegmentedControl<StatsRange> size="sm" fullWidth aria-label="Range" options={RANGES} value={range} onValueChange={setRange} />
        </div>
      </SectionHead>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <Tile label="Time listened" value={fmtListen(l.seconds)}>{delta(l.seconds, l.prev_seconds, (n) => fmtListen(n).replace(/ 00 m$/, ""), range)}</Tile>
        <Tile label="Plays" value={String(l.plays)}>{delta(l.plays, l.prev_plays, String, range)}</Tile>
        <Tile label="Streak" value={`${l.streak} day${l.streak === 1 ? "" : "s"}`}>Best: <b>{l.best_streak} day{l.best_streak === 1 ? "" : "s"}</b></Tile>
        <Tile label="Different tracks" value={String(l.tracks)}>of <b>{playable.length}</b> in the library</Tile>
      </div>
      <CalendarHeatmap calendar={data.calendar} />
      <WeekHours hours={data.hours} />
      <div className="grid gap-3.5 md:grid-cols-2">
        <TopCard top={data.top} />
        <ListsCard lists={data.lists} />
      </div>
      <div className="mt-2" />
      <LibraryStats lib={data.library} items={playable} />
      <div className="mt-2" />
      <StorageStats st={data.storage} />
    </div>
  );
}
