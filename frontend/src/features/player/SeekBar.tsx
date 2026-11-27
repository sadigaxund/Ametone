import { Slider } from "my-you-eye";
import { usePlayerTime } from "@/stores/playerStore";
import { seek } from "./playback";
import { fmtDur } from "./format";

const STEPS = 1000; // the legacy seek input ran 0-1000

/** Seek bar + elapsed/total times. Uses the library Slider (native range input). */
export function SeekBar() {
  const currentTime = usePlayerTime((s) => s.currentTime);
  const duration = usePlayerTime((s) => s.duration);
  const value = duration ? Math.round((currentTime / duration) * STEPS) : 0;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Slider
        aria-label="Seek"
        aria-valuetext={`${fmtDur(currentTime)} of ${fmtDur(duration)}`}
        min={0}
        max={STEPS}
        value={value}
        disabled={!duration}
        onChange={(e) => {
          if (duration) seek((Number(e.target.value) / STEPS) * duration);
        }}
      />
      <div className="flex justify-between text-xs tabular-nums text-muted">
        <span>{fmtDur(currentTime) || "0:00"}</span>
        <span>{fmtDur(duration) || "0:00"}</span>
      </div>
    </div>
  );
}
