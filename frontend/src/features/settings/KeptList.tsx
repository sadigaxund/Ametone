import { useState } from "react";
import { ArrowDownToLine, Disc3, Heart, ListMusic, Music, Plus, Tag, User, X } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { OptionSelect } from "@/features/download/effects/OptionSelect";
import { keptKey } from "@/features/offline/plan";
import { useOfflinePrefs, type KeptItem } from "@/features/offline/prefs";
import { toggleKeep } from "@/features/offline/keep";
import { useOffline } from "@/features/offline/store";
import type { Quality } from "@/features/offline/names";
import { fmtBytes } from "./format";
import { KeptPicker } from "./KeptPicker";

const QUALITY = [
  { value: "original", label: "Original" },
  { value: "compact", label: "Compact" },
];

const ICON: Record<KeptItem["kind"], typeof Music> = { track: Music, playlist: ListMusic, album: Disc3, artist: User, favorites: Heart, group: Tag };

/** Everything kept on this device: progress, quality per item (only here, never in the library), and unmark. */
export function KeptList({ compact }: { compact: boolean }) {
  const kept = useOfflinePrefs((s) => s.kept);
  const quality = useOfflinePrefs((s) => s.offlineQuality);
  const set = useOfflinePrefs((s) => s.set);
  const stats = useOffline((s) => s.kept);
  const [picking, setPicking] = useState(false);
  const setQuality = (k: KeptItem, q: Quality) => set({ kept: kept.map((x) => (keptKey(x) === keptKey(k) ? { ...x, quality: q } : x)) });
  return (
    <div className="flex min-w-0 flex-col py-2">
      <div className="flex min-w-0 items-center gap-2 py-1">
        <span className="text-sm font-semibold">Kept Offline</span>
        <Button variant="secondary" size="sm" className="ms-auto" onClick={() => setPicking(true)}>
          <Plus aria-hidden /> Add
        </Button>
      </div>
      {kept.length === 0 && (
        <p className="m-0 flex items-center gap-2 py-2 text-xs text-muted">
          <ArrowDownToLine aria-hidden className="size-4" /> Nothing kept yet. Add items here, or choose "Keep offline" in a menu.
        </p>
      )}
      {kept.map((k) => {
        const Icon = ICON[k.kind];
        const st = stats[keptKey(k)];
        const line = st ? `${st.stored} of ${st.total} · ${fmtBytes(st.bytes)}` : "Waiting for the next check";
        return (
          <div key={keptKey(k)} className="grid min-w-0 grid-cols-[2.25rem_minmax(0,1fr)_auto_2rem] items-center gap-2.5 py-1.5">
            <span className="grid size-9 place-items-center rounded-ui-sm bg-secondary text-muted"><Icon aria-hidden className="size-4" /></span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium">{k.name}</span>
              <span className="truncate text-xs text-muted">
                {line}
                {st?.waiting ? <span className="text-warning"> · {st.waiting} waiting</span> : null}
              </span>
            </span>
            <OptionSelect
              label={`Quality for ${k.name}`} className="w-28" disabled={!compact} options={QUALITY}
              value={k.quality ?? quality} onChange={(q) => setQuality(k, q as Quality)}
            />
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
