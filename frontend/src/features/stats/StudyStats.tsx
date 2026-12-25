import { useEffect } from "react";
import { Check, Clock, Flame, Trophy } from "lucide-react";
import type { StatsRange } from "@/api";
import { bestStreak, lastDays, streak, useStudyLog, type Day } from "@/features/study/log";
import { syncStudy } from "@/features/study/syncLog";
import { CalendarHeatmap, WeekHours } from "./Heatmaps";
import { fmtListen, SectionHead, Tiles } from "./parts";
import { change, RangeControl } from "./RangeControl";

const DAYS: Record<StatsRange, number | null> = { week: 7, month: 30, year: 365, all: null };
const CALENDAR_DAYS = 371;
const of = (days: [string, Day][], k: "s" | "r") => days.reduce((a, [, d]) => a + d[k], 0);
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
const at = (day: string) => new Date(`${day}T12:00:00`);

/** Stats › Study: the time studied over the range, and when. */
export function StudyStats({ range, onRange }: { range: StatsRange; onRange: (r: StatsRange) => void }) {
  const log = useStudyLog((s) => s.days);
  useEffect(() => void syncStudy(), []);
  const n = DAYS[range], now = lastDays(log, n), before = n === null ? [] : lastDays(log, n, true);
  const seconds = of(now, "s"), rounds = of(now, "r"), on = now.filter(([, d]) => d.s >= 60).length;
  const longest = now.reduce<[string, Day] | null>((a, d) => (d[1].s > (a?.[1].s ?? 0) ? d : a), null);
  const was = (k: "s" | "r") => (before.length ? of(before, k) : null);
  const run = streak(log), best = bestStreak(log);
  const hours = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const [k, d] of Object.entries(log)) for (const [h, s] of Object.entries(d.h)) hours[(at(k).getDay() + 6) % 7]![Number(h)]! += s / 60;
  return (
    <>
      <SectionHead title="Study"><RangeControl value={range} onChange={onRange} label="Study Range" /></SectionHead>
      <Tiles items={[
        { label: "Studied", value: fmtListen(seconds), icon: <Clock />, delta: change(seconds, was("s"), (v) => fmtListen(v).replace(/ 00 m$/, ""), range),
          detail: <>On <b>{days(on)}</b></> },
        { label: "Rounds Finished", value: String(rounds), icon: <Check />, delta: change(rounds, was("r"), String, range),
          detail: <><b>{on ? Math.round((rounds / on) * 10) / 10 : 0}</b> per day</> },
        { label: "Streak", value: days(run), icon: <Flame />, detail: <>Best: <b>{days(best)}</b></> },
        { label: "Longest Day", value: fmtListen(longest?.[1].s ?? 0), icon: <Trophy />,
          detail: longest ? <b>{at(longest[0]).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}</b> : "None yet" },
      ]} />
      <CalendarHeatmap calendar={lastDays(log, CALENDAR_DAYS).map(([k, d]) => [k, Math.round(d.s / 60)])} word="studied" />
      <WeekHours hours={hours.map((row) => row.map(Math.round))} title="When You Study" />
    </>
  );
}
