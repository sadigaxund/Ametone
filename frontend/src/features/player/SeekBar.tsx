import { useEffect, useState } from "react";
import { SeekBar as Bar } from "my-you-eye";
import { usePlayerTime } from "@/stores/playerStore";
import { seek } from "./playback";
import { fmtDuration } from "@/util/format";

/** Seek bar with elapsed and total time. Scrubbing moves only the playhead; the seek happens on release, and the playhead
 *  holds there until playback reports the new position. */
export function SeekBar() {
  const currentTime = usePlayerTime((s) => s.currentTime);
  const duration = usePlayerTime((s) => s.duration);
  const [drag, setDrag] = useState<number | null>(null);
  const [hold, setHold] = useState<number | null>(null);

  useEffect(() => {
    if (hold === null) return;
    const t = setTimeout(() => setHold(null), 1500); // never hold forever (seek failed, track changed)
    return () => clearTimeout(t);
  }, [hold]);
  if (hold !== null && Math.abs(currentTime - hold) < 1) setHold(null); // playback caught up

  const value = drag ?? hold ?? currentTime;
  return (
    // The track keeps the quiet secondary colour here, over a cover; the lighter slider track is for cards.
    <div className="flex min-w-0 flex-col gap-1 [--color-slider-track:var(--color-secondary)]">
      <Bar
        aria-label="Seek" min={0} max={duration || 0} step={1} keyStep={5} pageStep={30} value={value} disabled={!duration}
        formatValue={(v) => `${fmtDuration(v) || "0:00"}`}
        onValueChange={setDrag}
        onValueCommit={(v) => {
          setDrag(null);
          setHold(v);
          seek(Math.min(Math.max(0, v), duration));
        }}
      />
      <div className="flex justify-between text-xs tabular-nums text-muted">
        <span>{fmtDuration(value) || "0:00"}</span>
        <span>{fmtDuration(duration) || "0:00"}</span>
      </div>
    </div>
  );
}
