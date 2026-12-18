import { ChevronRight, FileAudio, HardDrive, ListMusic, Timer, TriangleAlert } from "lucide-react";
import { Card, CardContent } from "my-you-eye";
import { StatTile, TileBar } from "@/components/local/StatTile";
import type { LibraryItem, Stats } from "@/api";
import { openStatsList } from "./statsList";
import { BarRow, Box, fmtGb, MonthBars, monthLetter, monthName, SectionHead } from "./parts";

const FORMAT_TONE = ["bg-primary", "bg-chart-7", "bg-muted"];

const LOST = "missing_file";

/** Library: what you have, not what you played. */
export function LibraryStats({ lib, items }: { lib: Stats["library"]; items: LibraryItem[] }) {
  const thisMonth = lib.added[lib.added.length - 1]?.count ?? 0;
  const top = lib.formats[0];
  const fmts = lib.formats.slice(0, 2).map((f) => f.name).join(", ");
  const albums = new Set(items.flatMap((it) => (it.albums?.length ? it.albums : [it.album])).filter(Boolean)).size;
  const genres = new Set(items.flatMap((it) => it.genres ?? [])).size;
  const avg = lib.tracks ? Math.round(lib.seconds / lib.tracks / 60) : 0;
  const decMax = Math.max(1, ...lib.decades.map((d) => d.count));
  const genMax = Math.max(1, ...lib.genres.map((d) => d.count));
  // Tracks whose file is not found (LIB-62), a line only while there are any.
  const lost = items.filter((it) => it.missing).map((it) => it.id);
  const rows = lost.length ? [...lib.missing, { key: LOST, label: "File not found", count: lost.length, ids: lost }] : lib.missing;
  return (
    <section aria-label="Library" className="flex min-w-0 flex-col gap-3.5">
      <SectionHead title="Library" />
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <StatTile label="Tracks" value={String(lib.tracks)} icon={<ListMusic />} detail={<><b>+{thisMonth}</b> this month</>} />
        <StatTile label="Total Length" value={lib.seconds >= 3600 ? `${Math.round(lib.seconds / 3600)} h` : `${Math.round(lib.seconds / 60)} min`}
          icon={<Timer />} detail={<>Average <b>{avg} min</b></>} />
        <StatTile label="On Disk" value={fmtGb(lib.bytes)} icon={<HardDrive />} detail={top ? <>Mostly <b>{top.name}</b></> : "Nothing yet"}
          footer={<TileBar title={lib.formats.map((f) => `${f.name} ${Math.round((f.bytes / Math.max(1, lib.bytes)) * 100)}%`).join(" · ")}
            parts={lib.formats.slice(0, 3).map((f, i) => ({ value: f.bytes / Math.max(1, lib.bytes), className: FORMAT_TONE[i]! }))} />} />
        <StatTile label="Formats" value={String(lib.formats.length)} icon={<FileAudio />} detail={fmts || "Nothing yet"} />
      </div>
      <Card className="min-w-0">
        <CardContent size="md" className="grid grid-cols-3 divide-x divide-border">
          {([["Artists", lib.artists], ["Albums", albums], ["Genres", genres]] as const).map(([n, v]) => (
            <div key={n} className="flex min-w-0 flex-col items-center gap-0.5">
              <span className="text-2xl font-bold tabular-nums">{v}</span>
              <span className="text-sm text-muted">{n}</span>
            </div>
          ))}
        </CardContent>
      </Card>
      <Box title="Added per Month" note={`Last 12 months · ${thisMonth} this month`}>
        <MonthBars values={lib.added.map((a) => a.count)} labels={lib.added.map((a) => monthLetter(a.month))} titles={lib.added.map((a) => `${monthName(a.month)}: ${a.count}`)} />
      </Box>
      <div className="grid gap-3.5 md:grid-cols-2">
        <Box title="Decades" note="By tracks">
          {lib.decades.length === 0 && <p className="m-0 text-sm text-muted">No track has a year yet.</p>}
          {Array.from({ length: 6 }, (_, i) => lib.decades[i]).map((d, i) =>
            d ? <BarRow key={d.name} name={d.name} value={String(d.count)} frac={d.count / decMax} /> : <div key={i} className="h-[1.875rem]" />,
          )}
        </Box>
        <Box title="Genres in Library" note="By number of tracks">
          {lib.genres.length === 0 && <p className="m-0 text-sm text-muted">No track has a genre yet.</p>}
          {Array.from({ length: 6 }, (_, i) => lib.genres[i]).map((d, i) =>
            d ? <BarRow key={d.name} name={d.name} value={String(d.count)} frac={d.count / genMax} /> : <div key={i} className="h-[1.875rem]" />,
          )}
        </Box>
      </div>
      <Box title="Missing Metadata">
        {rows.map((m, i) => (
          <div key={m.key} className={`grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2.5 py-1.75 text-[0.8125rem] ${i ? "border-t border-border" : ""}`}>
            <span className="flex items-center gap-1.5">{m.label}{m.key === LOST && <TriangleAlert aria-hidden className="size-4 text-warning" />}</span>
            <span className="text-xs text-muted tabular-nums">{m.count} track{m.count === 1 ? "" : "s"}</span>
            <button type="button" disabled={!m.count}
              onClick={() => openStatsList({ title: m.label, icon: m.key, ids: m.ids, detail: m.key === LOST ? "Their files are not where they were" : "Tracks without this tag", section: "Missing Metadata" })}
              className="inline-flex cursor-pointer items-center text-xs text-primary disabled:cursor-default disabled:text-muted">
              Show <ChevronRight aria-hidden className="size-4" />
            </button>
          </div>
        ))}
      </Box>
    </section>
  );
}
