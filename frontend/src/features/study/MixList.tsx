import { Pause } from "lucide-react";
import { SegmentedControl } from "my-you-eye";
import { MIXES } from "@/features/ambient/mixes";
import type { PlayOrder } from "@/features/ambient/prefs";
import { OptionSelect } from "@/features/download/effects/OptionSelect";
import { PlayIcon } from "@/features/player/PlayIcon";
import { useStudyPrefs } from "./prefs";
import { pauseSound, pickSound, reorderSound, useStudySound } from "./sound";

const ORDER: { value: PlayOrder; label: string }[] = [{ value: "one", label: "One Mix" }, { value: "turn", label: "All in Turn" }, { value: "shuffle", label: "Shuffle" }];
const EVERY = [{ value: "180", label: "3 min" }, { value: "600", label: "10 min" }, { value: "1800", label: "30 min" }];

/** Study's own choice of the ten mixes; Background Sound keeps its own. */
export function MixList() {
  const { order, every } = useStudyPrefs();
  const heard = useStudySound((s) => (s.kind === "ambience" && (s.playing || s.loading) ? s.title : ""));
  const picked = useStudyPrefs((s) => s.mix);
  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl<PlayOrder> size="sm" fullWidth aria-label="Play order" options={ORDER} value={order} onValueChange={(v) => reorderSound({ order: v })} />
      <div className={`flex items-center justify-between text-sm ${order === "one" ? "text-muted" : ""}`}>
        <span className="whitespace-nowrap">Change Every</span>
        <span><OptionSelect label="Change every" options={EVERY} value={String(every)} disabled={order === "one"} onChange={(v) => reorderSound({ every: Number(v) })} /></span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {MIXES.map((m) => (
          <button key={m.id} type="button" aria-pressed={heard === m.name} aria-label={`${heard === m.name ? "Pause" : "Play"} ${m.name}`} title={m.line} onClick={() => (heard === m.name ? pauseSound() : pickSound({ mix: m.id }))} className="study-tile flex min-h-10 min-w-0 items-center gap-2 px-2.5 text-sm" data-on={(heard ? heard === m.name : picked === m.id) ? "" : undefined}>
            <span aria-hidden className="shrink-0 [&_svg]:size-3.5">{heard === m.name ? <Pause className="fill-current" /> : <PlayIcon />}</span>
            <span className="truncate">{m.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
