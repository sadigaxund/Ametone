import { useEffect, useState } from "react";
import { SeekBar as Bar } from "my-you-eye";
import { usePlayerTime } from "@/stores/playerStore";
import { getAudio } from "./engine";
import { seek } from "./playback";
import { fmtDur } from "./format";

/**
 * Seek bar + elapsed/total times (library SeekBar, in seconds). While scrubbing, the playhead and the elapsed time
 * follow the pointer and nothing is seeked; one seek happens on release (`onValueCommit`), and the playhead holds
 * there until playback reports the new position (no flash back to the old time).
 */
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
  // Keys seek by 5 s (Page: 30 s) from the real position, so repeats stack. Caught before the bar, whose keys move
  // by `step` (1 s); see .dev/port/my-you-eye-notes.md, SeekBar key step.
  const onKey = (e: React.KeyboardEvent) => {
    const by: Record<string, number> = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 };
    const to = e.key === "Home" ? 0 : e.key === "End" ? duration - 1 : by[e.key] !== undefined ? getAudio().currentTime + by[e.key]! : null;
    if (to === null || !duration) return;
    e.preventDefault();
    e.stopPropagation();
    const t = Math.min(Math.max(0, to), duration);
    setHold(t);
    seek(t);
  };
  return (
    <div className="flex min-w-0 flex-col gap-1" onKeyDownCapture={onKey}>
      <Bar
        aria-label="Seek" min={0} max={duration || 0} step={1} value={value} disabled={!duration}
        formatValue={(v) => `${fmtDur(v) || "0:00"}`}
        onValueChange={setDrag}
        onValueCommit={(v) => {
          setDrag(null);
          setHold(v);
          seek(Math.min(Math.max(0, v), duration));
        }}
      />
      <div className="flex justify-between text-xs tabular-nums text-muted">
        <span>{fmtDur(value) || "0:00"}</span>
        <span>{fmtDur(duration) || "0:00"}</span>
      </div>
    </div>
  );
}
