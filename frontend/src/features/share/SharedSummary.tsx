import { useQuery } from "@tanstack/react-query";
import { Heart, Link2 } from "lucide-react";
import { MediaRow } from "my-you-eye";
import { trackCoverUrl, getShareSummary, artistText, trackTitle, shareImageUrl, sharesKey, type LibraryItem, type StatsRange } from "@/api";
import { navigate } from "@/app/router";
import { paths } from "@/features/library/route";
import { playList } from "@/features/player";
import { Box, fmtListen, SectionHead } from "@/features/stats/parts";
import { shortCount } from "@/util/count";

const DAY = 86_400_000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Guests' listening over the Stats range: days for Week and Month, months for Year and All. */
function bars(daily: Record<string, number>, range: StatsRange): { label: string; title: string; v: number }[] {
  const now = new Date();
  if (range === "week" || range === "month") {
    const n = range === "week" ? 7 : 30;
    return Array.from({ length: n }, (_, i) => {
      const d = new Date(now.getTime() - (n - 1 - i) * DAY), k = iso(d);
      return { label: d.toLocaleString("en", range === "week" ? { weekday: "narrow" } : { day: "numeric" }), title: `${d.toLocaleDateString("en", { day: "numeric", month: "short" })}: ${fmtListen(daily[k] ?? 0)}`, v: daily[k] ?? 0 };
    });
  }
  const first = Object.keys(daily)[0];
  const months = range === "year" ? 12 : Math.max(1, first ? (now.getFullYear() - +first.slice(0, 4)) * 12 + now.getMonth() - (+first.slice(5, 7) - 1) + 1 : 1);
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1), ym = iso(d).slice(0, 7);
    const v = Object.entries(daily).reduce((a, [k, s]) => (k.startsWith(ym) ? a + s : a), 0);
    return { label: d.toLocaleString("en", { month: "narrow" }), title: `${d.toLocaleString("en", { month: "long", year: "numeric" })}: ${fmtListen(v)}`, v };
  });
}

/**
 * Stats › Shared (owner, 2026-12-05, S1 + S2): all your links together. Six totals (deleted links' numbers stay in
 * them), the most listened lists, the guests' top tracks, and guests' listening over the Stats range. Each list's own
 * page has its own numbers.
 */
export function SharedSummary({ range, items }: { range: StatsRange; items: LibraryItem[] }) {
  const { data } = useQuery({ queryKey: [...sharesKey, "summary"], queryFn: getShareSummary });
  if (!data || (!data.total && !data.opens)) return null;
  const byKey = new Map(items.map((it) => [it.track_id || it.youtube_id, it]));
  const tracks = data.top_tracks.flatMap((t) => (byKey.get(t.key) ? [{ ...t, it: byKey.get(t.key)! }] : []));
  const chart = bars(data.daily, range);
  const max = Math.max(1, ...chart.map((b) => b.v));
  const cards: [string, string, boolean?][] = [
    ["Opens", String(data.opens)], ["Listeners", String(data.listeners)], ["Listened", fmtListen(data.seconds)],
    ["Plays", String(data.plays)], ["List Hearts", shortCount(data.list_hearts), true], ["Track Hearts", shortCount(data.track_hearts), true],
  ];
  return (
    <>
      <div className="mt-2" />
      <SectionHead title="Shared" />
      <Box title="All Your Links" right={<span className="text-xs text-muted">{data.live} live of {data.total}</span>}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {cards.map(([k, v, hl]) => (
            <div key={k} className="flex min-w-0 flex-col rounded-ui-sm border border-fg/10 bg-fg/5 px-3 py-1.5">
              <span className="text-xs text-muted">{k}</span>
              <span className={`font-display text-lg font-semibold tabular-nums ${hl ? "text-primary" : ""}`}>{v}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="flex min-w-0 flex-col">
            <b className="mb-1 text-sm text-muted">Most Listened Lists</b>
            {data.top_lists.length ? data.top_lists.map((s, i) => (
              <MediaRow key={s.token} index={i + 1} title={s.title || "Shared"} cover={shareImageUrl(s, 96)}
                fallbackIcon={s.kind === "favorites" ? <Heart aria-hidden className="fill-current" /> : <Link2 aria-hidden />}
                subtitle={`${s.state === "ended" ? "ended · " : ""}${s.listeners} listener${s.listeners === 1 ? "" : "s"}${s.show_hearts ? ` · ${s.list_hearts ?? 0} ♥` : ""}`}
                meta={fmtListen(s.seconds)} onSelect={() => navigate(paths.shared(s.token))} />
            )) : <span className="py-2 text-sm text-muted">Nobody has listened yet.</span>}
          </div>
          <div className="flex min-w-0 flex-col">
            <b className="mb-1 text-sm text-muted">Guests' Top Tracks</b>
            {tracks.length ? tracks.map((t, i) => (
              <MediaRow key={t.key} index={i + 1} title={trackTitle(t.it)} titleSuffix={t.it.subtitle || undefined} cover={trackCoverUrl(t.it, 96)}
                subtitle={`${artistText(t.it)}${t.hearts ? ` · ${shortCount(t.hearts)} ♥` : ""}`}
                meta={`${t.plays} play${t.plays === 1 ? "" : "s"}`} onSelect={() => playList(tracks.map((x) => x.it), i, "Guests' Top Tracks")} />
            )) : <span className="py-2 text-sm text-muted">No plays by guests yet.</span>}
          </div>
        </div>
      </Box>
      <Box title="Guests' Listening" note={range === "week" || range === "month" ? "Per day" : "Per month"}>
        {/* Counted from 2026-12-05 on: earlier listening is in the totals above, not by day. */}
        <div className="flex h-28 items-end gap-0.5 border-b border-border">
          {chart.map((b, i) => (
            <i key={i} title={b.title} className="block min-h-0.5 flex-1 rounded-t bg-primary" style={{ height: `${(b.v / max) * 100}%`, opacity: b.v ? 0.9 : 0.25 }} />
          ))}
        </div>
        <div className="mt-1.5 flex text-[0.6875rem] text-muted">
          {chart.map((b, i) => <span key={i} className="flex-1 text-center">{chart.length <= 12 || i % 5 === 0 ? b.label : ""}</span>)}
        </div>
      </Box>
    </>
  );
}
