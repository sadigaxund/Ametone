import type { Stats } from "@/api";
import { Feather, Layers, Zap } from "lucide-react";
import { Meter, RangePlot } from "my-you-eye";
import { StatTile } from "@/components/local/StatTile";
import { Box, fmtGb, MonthBars, monthLetter, monthName, pct, SectionHead, TileBar } from "./parts";

const SOURCES = [
  { id: "device", label: "This Device", tone: "primary", dot: "bg-primary" },
  { id: "ssd", label: "Hot Copies (Cache)", tone: "chart-7", dot: "bg-chart-7" },
  { id: "hdd", label: "Library", tone: "muted", dot: "bg-muted" },
  { id: "compact", label: "Compact (Cache)", tone: "chart-3", dot: "bg-chart-3" },
] as const;
const SHORT = { device: "Device", ssd: "Hot", hdd: "Library", compact: "Compact" } as const;
const SOURCE_INFO = "• Device: kept on this device.\n• Hot: the faster drive.\n• Library: the music drive.\n• Compact: a smaller copy.\n• Wake-ups: how often the music drive had to start up.";
const fmtMs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);

/** Storage and speed, all time: where plays came from, how fast they started, data streamed. */
export function StorageStats({ st }: { st: Stats["storage"] }) {
  const plays = Object.values(st.sources).reduce((a, b) => a + b, 0);
  return (
    <section aria-label="Storage and Speed" className="flex min-w-0 flex-col gap-3.5">
      <SectionHead title="Storage and Speed" />
      <Box title="Where Plays Came From" noteBelow info={SOURCE_INFO} note={`${plays} plays · ${st.wakeups} wake-up${st.wakeups === 1 ? "" : "s"}`}>
        <Meter className="mt-2 mb-1.5" label="Where Plays Came From" height="0.875rem" segmentShape="square" items={SOURCES.map((s) => ({ label: s.label, value: st.sources[s.id], tone: s.tone }))} />
        {/* 2 x 2: swatch and name on the left, the share on the right. */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[0.8125rem]">
          {SOURCES.map((s) => (
            <span key={s.id} className="flex min-w-0 items-center gap-1.5 text-muted">
              <i className={`block size-2 shrink-0 rounded-[2px] ${s.dot}`} />{SHORT[s.id]}
              <span className="ms-auto font-medium text-fg tabular-nums">{plays ? Math.round((st.sources[s.id] / plays) * 100) : 0}%</span>
            </span>
          ))}
        </div>
      </Box>
      <Box title="Time to First Sound" note="Median ● and slowest 5% ○">
        <RangePlot
          label="Time to First Sound" scale="log" domain={[10, 10_000]} tone="primary" tickFormat={fmtMs} showAxis={false}
          rail range="soft" dotSize="md" halo="surface" minGap={1} edge="flush" layout="inline" columnGap="sm"
          columns="fixed" labelWidth={{ base: "3.75rem", sm: "4.375rem" }} valueWidth={{ base: "3.25rem", sm: "3.75rem" }}
          labelSize="sm" labelTone="fg" valueSize="xs" valueWeight="normal" valueTone="muted"
          rows={SOURCES.map((s) => {
            const { median, slow } = st.first_sound[s.id];
            const value = median == null ? "–" : <span title={slow == null ? undefined : `Median ${fmtMs(median)}, slowest 5% ${fmtMs(slow)}`}>{fmtMs(median)}</span>;
            return { label: SHORT[s.id], from: median ?? NaN, to: slow ?? NaN, value };
          })}
        />
        {/* Our own axis line: its labels end on the plot's edges. */}
        <div className="@container">
          <div className="grid grid-cols-[3.75rem_minmax(0,1fr)_3.25rem] gap-2.5 text-[0.6875rem] text-muted @sm:grid-cols-[4.375rem_minmax(0,1fr)_3.75rem]">
            <span /><span className="flex justify-between"><span>10 ms</span><span>100 ms</span><span>1 s</span><span>10 s</span></span><span />
          </div>
        </div>
      </Box>
      <Box title="Data Streamed" note="Per month">
        <MonthBars values={st.streamed.map((s) => s.bytes)} labels={st.streamed.map((s) => monthLetter(s.month))} titles={st.streamed.map((s) => `${monthName(s.month)}: ${fmtGb(s.bytes)}`)} />
      </Box>
      <div className="grid gap-2.5 md:grid-cols-3">
        <StatTile label="Device Cache Hit Rate" value={pct(st.device_hit_rate)} icon={<Zap />}
          detail={<><b>{st.sources.device.toLocaleString()}</b> of {plays.toLocaleString()} plays from this device</>}
          footer={<TileBar label="Device Cache Hit Rate" parts={[{ label: "From This Device", value: st.device_hit_rate ?? 0 }]} />} />
        <StatTile label="Saved by Compact Copies" value={fmtGb(st.compact_saved)} icon={<Feather />}
          detail={<>Over <b>{st.sources.compact.toLocaleString()}</b> Compact play{st.sources.compact === 1 ? "" : "s"}</>} />
        <StatTile label="Preview Chunks Reused" value={pct(st.preview_reuse)} icon={<Layers />}
          detail={st.preview ? <><b>{st.preview.reused.toLocaleString()}</b> of {(st.preview.reused + st.preview.rendered).toLocaleString()} chunks</> : "Effects previews"}
          footer={<TileBar label="Preview Chunks Reused" parts={[{ label: "Reused", value: st.preview_reuse ?? 0 }]} />} />
      </div>
    </section>
  );
}
