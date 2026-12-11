// Listening stats of the phone library: the same running totals as the server's stats.py, and the Stats tab's
// report built from them (stats_report.py, without the server-only parts: storage, stories).
import type { Stats, StatsRange, TopRow } from "../stats";
import type { LibraryItem } from "../library";
import { saveSoon, type PhoneDoc } from "./db";

const day = (d: Date) => d.toISOString().slice(0, 10);
const RANGE: Record<StatsRange, number | null> = { week: 7, month: 30, year: 365, all: null };

export function recordListen(d: PhoneDoc, b: { id?: string; at?: string; track_id: string; seconds: number; played: boolean; finished: boolean; skipped: boolean }) {
  if (b.id) {
    if (d.seen.includes(b.id)) return;
    d.seen = [...d.seen.slice(-999), b.id];
  }
  const when = b.at ? new Date(b.at) : new Date();
  const s = Math.max(0, Math.min(b.seconds || 0, 4 * 3600));
  const dd = (d.stats.days[day(when)] ??= { s: 0, p: 0, t: {} });
  dd.s += s;
  const t = (dd.t[b.track_id] ??= [0, 0]);
  t[0] += s;
  d.stats.hours[(when.getDay() + 6) % 7]![when.getHours()]! += s;
  const tr = (d.stats.tracks[b.track_id] ??= { s: 0, p: 0, f: 0, k: 0, last: null });
  tr.s += s;
  if (b.finished) tr.f++;
  if (b.skipped) tr.k++;
  if (b.played) {
    dd.p++;
    t[1]++;
    tr.p++;
    tr.last = when.toISOString().slice(0, 19);
  }
  saveSoon();
}

function streaks(days: PhoneDoc["stats"]["days"]): [number, number] {
  const on = new Set(Object.entries(days).filter(([, v]) => v.s >= 60).map(([k]) => k));
  const back = (i: number) => day(new Date(Date.now() - i * 86_400_000));
  let cur = 0;
  for (let i = on.has(back(0)) ? 0 : 1; on.has(back(i)); i++) cur++; // today may still be ahead
  let best = 0, run = 0, prev = "";
  for (const k of [...on].sort()) {
    run = prev && day(new Date(new Date(prev).getTime() + 86_400_000)) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return [cur, best];
}

export function buildReport(d: PhoneDoc, range: StatsRange, items: LibraryItem[]): Stats {
  const n = RANGE[range] ?? null;
  const since = n === null ? "" : day(new Date(Date.now() - (n - 1) * 86_400_000));
  const inRange = Object.entries(d.stats.days).filter(([k]) => k >= since);
  const per = new Map<string, [number, number]>();
  for (const [, v] of inRange) for (const [tid, [s, p]] of Object.entries(v.t)) {
    const x = per.get(tid) ?? [0, 0];
    per.set(tid, [x[0] + s, x[1] + p]);
  }
  const byTid = new Map(items.map((it) => [it.track_id, it]));
  const groups = { artists: new Map<string, [number, number]>(), albums: new Map<string, [number, number]>(), genres: new Map<string, [number, number]>() };
  for (const [tid, [s, p]] of per) {
    const it = byTid.get(tid);
    if (!it) continue;
    for (const [g, vals] of [["artists", it.artists], ["albums", it.albums.length ? it.albums : [it.album]], ["genres", it.genres]] as const) {
      for (const v of new Set(vals.filter(Boolean))) {
        const x = groups[g].get(v) ?? [0, 0];
        groups[g].set(v, [x[0] + s, x[1] + p]);
      }
    }
  }
  const top = (m: Map<string, [number, number]>): TopRow[] => [...m].sort((a, b) => b[1][0] - a[1][0]).slice(0, 5).map(([name, [seconds, plays]]) => ({ name, seconds, plays }));
  const tracks = [...per].filter(([tid, [s]]) => byTid.has(tid) && s > 0).sort((a, b) => b[1][0] - a[1][0]).slice(0, 5)
    .map(([tid, [seconds, plays]]) => { const it = byTid.get(tid)!; return { id: it.id, track_id: tid, name: it.title || "No Title", sub: it.artists.join(", ") || "No Artist", seconds, plays }; });
  const [streak, best] = streaks(d.stats.days);
  const count = (f: (it: LibraryItem) => string[]) => { const c = new Map<string, number>(); for (const it of items) for (const v of new Set(f(it))) c.set(v, (c.get(v) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1]); };
  return {
    range,
    listening: {
      seconds: inRange.reduce((a, [, v]) => a + v.s, 0), plays: inRange.reduce((a, [, v]) => a + v.p, 0), streak, best_streak: best,
      tracks: [...per.values()].filter(([s]) => s >= 30).length, prev_seconds: null, prev_plays: null,
    },
    calendar: Object.entries(d.stats.days).filter(([k]) => k >= day(new Date(Date.now() - 370 * 86_400_000))).sort().map(([k, v]) => [k, Math.round(v.s / 60)]),
    hours: d.stats.hours.map((r) => r.map((s) => Math.round(s / 60))),
    top: { tracks, artists: top(groups.artists), albums: top(groups.albums), genres: top(groups.genres) },
    lists: [],
    library: {
      tracks: items.length, seconds: items.reduce((a, it) => a + (it.duration || 0), 0), bytes: d.tracks.reduce((a, t) => a + t.size, 0),
      artists: count((it) => it.artists).length,
      formats: [...count((it) => [(it.filename.split(".").pop() ?? "").toUpperCase()])].map(([name]) => ({ name, bytes: d.tracks.filter((t) => t.name.toUpperCase().endsWith(`.${name}`)).reduce((a, t) => a + t.size, 0) })),
      added: count((it) => [it.created_at.slice(0, 7)]).map(([month, c]) => ({ month, count: c })).sort((a, b) => a.month.localeCompare(b.month)),
      decades: count((it) => (it.year && /^\d{4}/.test(String(it.year)) ? [`${String(it.year).slice(0, 3)}0s`] : [])).map(([name, c]) => ({ name, count: c })),
      genres: count((it) => it.genres).slice(0, 12).map(([name, c]) => ({ name, count: c })),
      missing: [],
    },
    storage: {
      sources: { device: 0, ssd: 0, hdd: 0, compact: 0 }, wakeups: 0,
      first_sound: { device: { median: null, slow: null, n: 0 }, ssd: { median: null, slow: null, n: 0 }, hdd: { median: null, slow: null, n: 0 }, compact: { median: null, slow: null, n: 0 } },
      streamed: [], device_hit_rate: null, compact_saved: 0, preview_reuse: null,
    },
    stories: [],
  };
}
