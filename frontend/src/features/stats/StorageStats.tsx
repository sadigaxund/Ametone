import type { Stats } from "@/api";
import { Feather, Layers, Zap } from "lucide-react";
import { StatTile, TileBar } from "@/components/local/StatTile";
import { Box, fmtGb, MonthBars, monthLetter, monthName, pct, SectionHead } from "./parts";

const SOURCES = [
  { id: "device", label: "This Device", tone: "bg-primary" },
  { id: "ssd", label: "Hot Copies (Cache)", tone: "bg-chart-7" },
  { id: "hdd", label: "Library", tone: "bg-muted" },
  { id: "compact", label: "Compact (Cache)", tone: "bg-chart-3" },
] as const;
const SHORT = { device: "Device", ssd: "Hot", hdd: "Library", compact: "Compact" } as const;
const SOURCE_INFO = "Device: this device's own copy. Hot: hot copies on the server's Cache drive. Library: straight from the library drive. Compact: compact copies on the Cache drive. Wake-ups: times the library drive had to spin up.";
const lx = (ms: number) => (Math.log10(Math.min(10_000, Math.max(10, ms))) - 1) / 3; // 10 ms .. 10 s
const fmtMs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);

/** Storage and speed, all time: where plays came from, how fast they started, data streamed. */
export function StorageStats({ st }: { st: Stats["storage"] }) {
  const plays = Object.values(st.sources).reduce((a, b) => a + b, 0);
  return (
    <section aria-label="Storage and speed" className="flex min-w-0 flex-col gap-3.5">
      <SectionHead title="Storage and speed" />
      {/* Stacked share bar with a legend: my-you-eye Meter when it ships (my-you-eye#138). */}
      <Box title="Where Plays Came From" noteBelow info={SOURCE_INFO} note={`${plays} plays · ${st.wakeups} wake-up${st.wakeups === 1 ? "" : "s"}`}>
        <div className="my-2 mb-1.5 flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-secondary">
          {SOURCES.map((s) => (st.sources[s.id] ? <i key={s.id} className={`block h-full ${s.tone}`} style={{ width: `${(st.sources[s.id] / plays) * 100}%` }} /> : null))}
        </div>
        {/* 2 x 2: swatch and name on the left, the share on the right (P2, owner 2026-12-11). */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[0.8125rem]">
          {SOURCES.map((s) => (
            <span key={s.id} className="flex min-w-0 items-center gap-1.5 text-muted">
              <i className={`block size-2 shrink-0 rounded-[2px] ${s.tone}`} />{SHORT[s.id]}
              <span className="ms-auto font-medium text-fg tabular-nums">{plays ? Math.round((st.sources[s.id] / plays) * 100) : 0}%</span>
            </span>
          ))}
        </div>
      </Box>
      {/* Median and slowest-5% dots per row, drawn here until my-you-eye ships a RangePlot (my-you-eye#145). */}
      <Box title="Time to first sound" note="Median ● and slowest 5% ○">
        {SOURCES.map((s) => {
          const f = st.first_sound[s.id];
          const m = f.median, p = f.slow;
          return (
            <div key={s.id} className="grid grid-cols-[3.75rem_minmax(0,1fr)_3.25rem] items-center gap-2.5 py-2 text-[0.8125rem] sm:grid-cols-[4.375rem_minmax(0,1fr)_3.75rem]">
              <span>{SHORT[s.id]}</span>
              <span className="relative h-5 before:absolute before:inset-x-0 before:top-1/2 before:h-0.5 before:-translate-y-1/2 before:bg-secondary">
                {m != null && p != null && (
                  <>
                    <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-primary/45" style={{ left: `${lx(m) * 100}%`, width: `${Math.max(0, lx(p) - lx(m)) * 100}%` }} />
                    <span className="absolute top-1/2 size-3 -translate-1/2 rounded-full bg-primary shadow-[0_0_0_2px_var(--color-surface)]" style={{ left: `${lx(m) * 100}%` }} title={`Median ${fmtMs(m)}`} />
                    {/* Never on top of the median: at least one dot width to its right. */}
                    <span className="absolute top-1/2 box-border size-3 -translate-1/2 rounded-full border-2 border-primary bg-surface" style={{ left: `max(calc(${lx(m) * 100}% + 1rem), ${lx(p) * 100}%)` }} title={`Slowest 5% ${fmtMs(p)}`} />
                  </>
                )}
              </span>
              <span className="text-right text-xs text-muted tabular-nums">{m != null ? fmtMs(m) : "–"}</span>
            </div>
          );
        })}
        <div className="grid grid-cols-[3.75rem_minmax(0,1fr)_3.25rem] gap-2.5 text-[0.6875rem] text-muted sm:grid-cols-[4.375rem_minmax(0,1fr)_3.75rem]">
          <span /><span className="flex justify-between"><span>10 ms</span><span>100 ms</span><span>1 s</span><span>10 s</span></span><span />
        </div>
      </Box>
      <Box title="Data streamed" note="Per month">
        <MonthBars values={st.streamed.map((s) => s.bytes)} labels={st.streamed.map((s) => monthLetter(s.month))} titles={st.streamed.map((s) => `${monthName(s.month)}: ${fmtGb(s.bytes)}`)} />
      </Box>
      <div className="grid gap-2.5 md:grid-cols-3">
        <StatTile label="Device cache hit rate" value={pct(st.device_hit_rate)} icon={<Zap />}
          detail={<><b>{st.sources.device.toLocaleString()}</b> of {plays.toLocaleString()} plays from this device</>}
          footer={<TileBar parts={[{ value: st.device_hit_rate ?? 0, className: "bg-primary" }]} />} />
        <StatTile label="Saved by Compact copies" value={fmtGb(st.compact_saved)} icon={<Feather />}
          detail={<>Over <b>{st.sources.compact.toLocaleString()}</b> Compact play{st.sources.compact === 1 ? "" : "s"}</>} />
        <StatTile label="Preview chunks reused" value={pct(st.preview_reuse)} icon={<Layers />}
          detail={st.preview ? <><b>{st.preview.reused.toLocaleString()}</b> of {(st.preview.reused + st.preview.rendered).toLocaleString()} chunks</> : "Effects previews"}
          footer={<TileBar parts={[{ value: st.preview_reuse ?? 0, className: "bg-primary" }]} />} />
      </div>
    </section>
  );
}
