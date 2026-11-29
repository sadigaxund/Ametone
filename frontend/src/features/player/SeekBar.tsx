import { useEffect, useRef, useState } from "react";
import { Slider } from "my-you-eye";
import { usePlayerTime } from "@/stores/playerStore";
import { getAudio } from "./engine";
import { seek } from "./playback";
import { fmtDur } from "./format";

const STEPS = 1000; // the legacy seek input ran 0-1000

/**
 * Seek bar + elapsed/total times. Uses the library Slider (native range input).
 * While dragging, the knob and the elapsed time follow the pointer and nothing is seeked; one seek happens on
 * release, and the knob holds there until playback reports the new position (no flash back). Seeking on every
 * move made the audio buffer over and over (play button flickering into its spinner, piled-up range requests,
 * a knob trailing the pointer). Keys seek by 5 s (Page: 30 s); any other change outside a drag (the browser's own
 * `change` after a release, which equals the shown value) is ignored.
 */
export function SeekBar() {
  const currentTime = usePlayerTime((s) => s.currentTime);
  const duration = usePlayerTime((s) => s.duration);
  const [drag, setDrag] = useState<number | null>(null); // slider units while dragging
  const [hold, setHold] = useState<number | null>(null); // released here; shown until playback gets there
  const release = useRef<AbortController | null>(null);
  const latest = useRef(0);
  const live = duration ? (currentTime / duration) * STEPS : 0;

  useEffect(() => {
    if (hold === null) return;
    const t = setTimeout(() => setHold(null), 1500); // never hold forever (seek failed, track changed)
    return () => clearTimeout(t);
  }, [hold]);
  if (hold !== null && Math.abs(live - hold) < 5) setHold(null); // playback caught up

  const end = () => {
    if (!release.current) return;
    release.current.abort();
    release.current = null;
    if (duration) seek((latest.current / STEPS) * duration);
    setHold(latest.current);
    setDrag(null);
  };
  const start = () => {
    release.current?.abort();
    release.current = new AbortController();
    const opts = { signal: release.current.signal };
    window.addEventListener("pointerup", end, opts);
    window.addEventListener("pointercancel", end, opts);
  };

  const value = drag ?? hold ?? live;
  const shownTime = duration ? (value / STEPS) * duration : 0;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Slider
        aria-label="Seek"
        aria-valuetext={`${fmtDur(shownTime)} of ${fmtDur(duration)}`}
        min={0}
        max={STEPS}
        step={0.1}
        value={value}
        disabled={!duration}
        onPointerDown={start}
        onKeyDown={(e) => {
          const by: Record<string, number> = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 };
          const to = e.key === "Home" ? 0 : e.key === "End" ? duration - 1 : by[e.key] !== undefined ? getAudio().currentTime + by[e.key]! : null; // the real position: repeats stack
          if (to === null || !duration) return;
          e.preventDefault();
          seek(Math.min(Math.max(0, to), duration));
        }}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (release.current) {
            latest.current = v;
            setDrag(v);
          } else if (duration && Math.abs(v - value) > 0.5) {
            // Set from outside (assistive tech, scripts). The browser's own `change` after a release carries the
            // value already shown, so it never seeks back.
            seek((v / STEPS) * duration);
          }
        }}
      />
      <div className="flex justify-between text-xs tabular-nums text-muted">
        <span>{fmtDur(shownTime) || "0:00"}</span>
        <span>{fmtDur(duration) || "0:00"}</span>
      </div>
    </div>
  );
}
