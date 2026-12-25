import { useState } from "react";
import { ArrowDownToLine, Disc3, Heart, ListMusic, Music, Plus, Tag, User, X } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { keptKey } from "@/features/offline/plan";
import { useOfflinePrefs, type KeptItem } from "@/features/offline/prefs";
import { toggleKeep } from "@/features/offline/keep";
import { useOffline, type TrackStatus } from "@/features/offline/store";
import { fmtBytes, plural } from "./format";
import { InfoLabel } from "./InfoLabel";
import { KeptPicker } from "./KeptPicker";

const ICON: Record<KeptItem["kind"], typeof Music> = { track: Music, playlist: ListMusic, album: Disc3, artist: User, favorites: Heart, group: Tag };

/** One line on what the kept tracks do now: what they wait for, else how many are still coming. */
function keptLine(all: TrackStatus[]): string {
  const mine = all.filter((t) => t.origin === "kept");
  for (const [why, what] of [["wifi", "Wi-Fi"], ["server", "the server"], ["space", "space"]] as const) {
    const n = mine.filter((t) => t.state === "waiting" && t.why === why).length;
    if (n) return `${n === 1 ? "1 track waits" : `${n} tracks wait`} for ${what}`;
  }
  const n = mine.filter((t) => t.state === "downloading").length;
  return n ? `Downloading ${plural(n, "track")}` : "Everything kept is on this device";
}

/** Everything kept on this device: progress and unmark. Quality is one setting for all (Offline Quality). */
export function KeptList() {
  const kept = useOfflinePrefs((s) => s.kept);
  const stats = useOffline((s) => s.kept);
  const now = useOffline((s) => keptLine(Object.values(s.byTrack)));
  const [picking, setPicking] = useState(false);
  return (
    <div className="flex min-w-0 flex-col py-2">
      <div className="flex min-w-0 items-center gap-2 py-1">
        <span className="text-sm font-semibold"><InfoLabel info="Press Add, or choose Keep offline in the menu of a song, playlist, album or artist.">Kept Offline</InfoLabel></span>
        <Button variant="secondary" size="sm" className="ms-auto" onClick={() => setPicking(true)}>
          <Plus aria-hidden /> Add
        </Button>
      </div>
      {/* Always here, so nothing under it moves. */}
      <p className="m-0 flex items-center gap-2 pb-2 text-xs text-muted">
        <ArrowDownToLine aria-hidden className="size-4 shrink-0" /> {kept.length ? now : "Nothing kept yet."}
      </p>
      {kept.map((k) => {
        const Icon = ICON[k.kind];
        const st = stats[keptKey(k)];
        const line = st ? `${st.stored} of ${st.total} · ${fmtBytes(st.bytes)}` : "Waiting for the next check";
        return (
          <div key={keptKey(k)} className="grid min-w-0 grid-cols-[2.25rem_minmax(0,1fr)_2rem] items-center gap-2.5 py-1.5">
            <span className="grid size-9 place-items-center rounded-ui-sm bg-secondary text-muted"><Icon aria-hidden className="size-4" /></span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium">{k.name}</span>
              <span className="truncate text-xs text-muted">
                {line}
                {st?.waiting ? <span className="text-warning"> · {st.waiting} waiting</span> : null}
              </span>
            </span>
            <Tooltip content="Stop keeping offline">
              <Button variant="ghost" size="icon-sm" aria-label={`Stop keeping ${k.name} offline`} onClick={() => void toggleKeep(k)}>
                <X aria-hidden />
              </Button>
            </Tooltip>
          </div>
        );
      })}
      <KeptPicker open={picking} onOpenChange={setPicking} />
    </div>
  );
}
