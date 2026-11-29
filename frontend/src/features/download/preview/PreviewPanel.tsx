import { Button, Card, CardContent, RangeSlider, Tooltip, type RangeSliderOverlay } from "my-you-eye";
import { Pause, Play } from "lucide-react";
import { useSource } from "@/stores/downloadSource";
import { usePreview } from "@/stores/previewStore";
import { formatTime } from "../format";
import { applyRange, commitRangeKnob, seekTo, togglePreview } from "./controller";
import { TimeInput } from "./TimeInput";

export function PreviewPanel() {
  const duration = usePreview((s) => s.duration);
  const start = usePreview((s) => s.start);
  const end = usePreview((s) => s.end);
  const silence = usePreview((s) => s.silence);
  const playing = usePreview((s) => s.playing);
  const loading = usePreview((s) => s.loading);
  const pointer = usePreview((s) => s.pointer);
  const currentTime = usePreview((s) => s.currentTime);
  const readyUntil = usePreview((s) => s.readyUntil);
  const canPreview = useSource((s) => s.canPreview);
  const limitReason = useSource((s) => s.limitReason);

  const overlays: RangeSliderOverlay[] = [];
  if (silence.leading > 0) overlays.push({ from: 0, to: silence.leading, tone: "muted" });
  if (silence.trailing > 0) overlays.push({ from: duration - silence.trailing, to: duration, tone: "muted" });
  const rendered = pointer ? Math.max(readyUntil, currentTime) : null;

  const label = playing ? "Pause preview" : "Play preview";
  const button = (
    <Button
      type="button"
      size="lg"
      className="w-12 px-0"
      disabled={!canPreview}
      aria-label={label}
      onClick={() => {
        if (canPreview && !loading) togglePreview();
      }}
    >
      {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
    </Button>
  );

  return (
    <Card className="min-w-0">
      {/* P1 (approved 2026-11-29): play, time, then Start and End (labels inside) on one row; the bar below. On a
          phone the fields move under the bar. */}
      <CardContent size="lg" className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="flex min-w-0 items-center gap-3">
          <Tooltip content={canPreview ? label : limitReason || "Preview unavailable"}>
            <span>{button}</span>
          </Tooltip>
          <p className="font-mono text-sm tabular-nums" aria-label="Playback position">
            {formatTime(currentTime)} <span className="text-muted">/ {formatTime(duration)}</span>
          </p>
        </div>
        <div className="order-3 flex min-w-0 items-center gap-2 sm:order-2">
          <TimeInput label="Start" value={start} onCommit={(s) => applyRange(Math.min(Math.max(0, Math.min(duration, s)), end - 1), end)} />
          <TimeInput label="End" value={end} onCommit={(s) => applyRange(start, Math.max(Math.max(0, Math.min(duration, s)), start + 1))} />
        </div>
        <div className="order-2 flex min-w-0 items-center sm:order-3 sm:col-span-2">
          <RangeSlider
            className="min-w-0 flex-1"
            min={0}
            max={duration}
            step={1}
            value={[start, end]}
            onValueChange={([a, b]) => applyRange(a, b)}
            overlays={overlays}
            marker={pointer ? currentTime : null}
            markerDraggable
            markerLabel="Playback position"
            onMarkerCommit={(t) => seekTo(Math.min(Math.max(t, start), end))}
            hoverValue={(t) => (t < start || t > end ? "outside range" : null)}
            formatValue={formatTime}
            thumbLabels={["Start time", "End time"]}
            progress={pointer ? currentTime : null}
            buffered={rendered}
            onValueCommit={(_, thumb) => commitRangeKnob(thumb)}
          />
        </div>
      </CardContent>
    </Card>
  );
}
