import { Button, Card, CardContent, SegmentedControl, Tooltip } from "my-you-eye";
import { Pause, Play } from "lucide-react";
import { useEffects } from "@/stores/downloadEffects";
import { useSource } from "@/stores/downloadSource";
import { usePreview } from "@/stores/previewStore";
import { setOriginal } from "../effects/fxActions";
import { formatTime } from "../format";
import { applyRange, commitRangeKnob, togglePreview } from "./controller";
import { TimeField } from "./TimeField";
import { WaveBars } from "./WaveBars";

const AB = [{ value: "before", label: "Before" }, { value: "after", label: "After" }] as const;

/**
 * Layout A (approved 2026-12-03): the bars with the trim handles, then one row: play, position / total, the trim
 * times (T2, typed in place) and Before / After (Before plays the source: the "Original" switch, settings kept).
 */
export function PreviewPanel() {
  const duration = usePreview((s) => s.duration);
  const playing = usePreview((s) => s.playing);
  const loading = usePreview((s) => s.loading);
  const currentTime = usePreview((s) => s.currentTime);
  const start = usePreview((s) => s.start);
  const end = usePreview((s) => s.end);
  const canPreview = useSource((s) => s.canPreview);
  const limitReason = useSource((s) => s.limitReason);
  const original = useEffects((s) => s.original);
  const label = playing ? "Pause preview" : "Play preview";

  return (
    <Card className="min-w-0">
      <CardContent size="lg" className="flex min-w-0 flex-col gap-4">
        <WaveBars />
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <Tooltip content={canPreview ? label : limitReason || "Preview unavailable"}>
            <span>
              <Button variant="secondary" shape="round" size="icon-lg" disabled={!canPreview} aria-label={label} onClick={() => canPreview && !loading && togglePreview()}>
                {playing ? <Pause aria-hidden className="fill-current" /> : <Play aria-hidden className="fill-current" />}
              </Button>
            </span>
          </Tooltip>
          <p className="m-0 whitespace-nowrap text-sm tabular-nums" aria-label="Position and length">
            {formatTime(currentTime)} <span className="text-muted">/ {formatTime(duration)}</span>
          </p>
          <span className="flex-1" />
          {duration > 0 && (
            <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted">
              Trim
              <TimeField label="Trim start" value={start} onCommit={(t) => { applyRange(Math.min(Math.max(0, t), end - 1), end); commitRangeKnob(0); }} />
              <span aria-hidden>–</span>
              <TimeField label="Trim end" value={end} onCommit={(t) => { applyRange(start, Math.max(Math.min(duration, t), start + 1)); commitRangeKnob(1); }} />
            </span>
          )}
          <Tooltip content="Before: the original, no effects (your settings are kept). After: with your effects.">
            <span>
              <SegmentedControl<"before" | "after"> size="sm" aria-label="Before or after effects" options={AB} value={original ? "before" : "after"} onValueChange={(v) => setOriginal(v === "before")} />
            </span>
          </Tooltip>
        </div>
      </CardContent>
    </Card>
  );
}
