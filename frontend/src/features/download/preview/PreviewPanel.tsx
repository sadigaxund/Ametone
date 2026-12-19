import { useEffect, useState } from "react";
import { Button, Card, CardContent, Spinner, Tooltip } from "my-you-eye";
import { Pause } from "lucide-react";
import { PlayIcon } from "@/features/player/PlayIcon";
import { useSource, waitingFor } from "@/stores/downloadSource";
import { usePreview } from "@/stores/previewStore";
import { formatTime } from "../format";
import { applyRange, commitRangeKnob, togglePreview } from "./controller";
import { TimeField } from "./TimeField";
import { WaveBars } from "./WaveBars";

/** `on` for longer than a moment, so a quick start shows no flash. */
function useLasting(on: boolean, ms = 300) {
  const [lasts, setLasts] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setLasts(true), ms);
    return () => { clearTimeout(t); setLasts(false); };
  }, [on, ms]);
  return lasts;
}

/** The preview card: the bars with the trim handles, then play, position / total and the typed trim times. */
export function PreviewPanel() {
  const duration = usePreview((s) => s.duration);
  const playing = usePreview((s) => s.playing);
  const loading = usePreview((s) => s.loading);
  const currentTime = usePreview((s) => s.currentTime);
  const start = usePreview((s) => s.start);
  const end = usePreview((s) => s.end);
  const canPreview = useSource((s) => s.canPreview);
  const limitReason = useSource((s) => s.limitReason);
  const waits = useSource(waitingFor);
  const slow = useLasting(loading);
  const label = slow ? "Stop loading" : playing ? "Pause preview" : "Play preview";

  return (
    <Card className="min-w-0">
      <CardContent size="lg" className="flex min-w-0 flex-col gap-4">
        <WaveBars />
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <Tooltip content={canPreview ? label : limitReason || "Preview unavailable"}>
            <span>
              <Button variant="secondary" shape="round" size="icon-lg" disabled={!canPreview} aria-label={label} aria-busy={loading || !!waits} onClick={() => canPreview && togglePreview()}>
                {slow || waits ? <Spinner size="sm" aria-hidden /> : playing ? <Pause aria-hidden className="fill-current" /> : <PlayIcon />}
              </Button>
            </span>
          </Tooltip>
          {waits ? <p className="m-0 text-sm text-muted" role="status">{waits}</p> : (
            <p className="m-0 whitespace-nowrap text-sm tabular-nums" aria-label="Position and length">
              {formatTime(currentTime)} <span className="text-muted">/ {formatTime(duration)}</span>
            </p>
          )}
          <span className="flex-1" />
          {duration > 0 && !waits && (
            <span className="flex items-center gap-1 whitespace-nowrap text-xs text-muted">
              <span className="mr-1">Trim</span>
              <TimeField label="Trim start" value={start} onCommit={(t) => { applyRange(Math.min(Math.max(0, t), end - 1), end, "start"); commitRangeKnob(0); }} />
              <span aria-hidden>–</span>
              <TimeField label="Trim end" value={end} onCommit={(t) => { applyRange(start, Math.max(Math.min(duration, t), start + 1), "end"); commitRangeKnob(1); }} />
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
