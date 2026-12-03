import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Checkbox, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Input, SegmentedControl, Button } from "my-you-eye";
import { trackTitle } from "@/api";
import { useLibrary, usePlaylists } from "@/features/library/data";
import { trackKey } from "@/features/library/filter";
import { sameKept, useOfflinePrefs, type KeptItem } from "@/features/offline/prefs";
import { toggleKeep } from "@/features/offline/keep";

type Kind = "playlist" | "album" | "artist" | "track";
const KINDS = [
  { value: "playlist" as const, label: "Playlists" },
  { value: "album" as const, label: "Albums" },
  { value: "artist" as const, label: "Artists" },
  { value: "track" as const, label: "Tracks" },
];

/** Settings > Kept Offline > Add: pick playlists, albums, artists or tracks to keep on this device. */
export function KeptPicker({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { items } = useLibrary();
  const { playlists } = usePlaylists();
  const kept = useOfflinePrefs((s) => s.kept);
  const [kind, setKind] = useState<Kind>("playlist");
  const [q, setQ] = useState("");
  const options: KeptItem[] = useMemo(() => {
    const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (kind === "playlist") return playlists.map((p) => ({ kind, key: p.id, name: p.name }));
    if (kind === "album") return uniq(items.flatMap((it) => (it.albums?.length ? it.albums : [it.album]))).map((a) => ({ kind, key: a, name: a }));
    if (kind === "artist") return uniq(items.flatMap((it) => it.artists)).map((a) => ({ kind, key: a, name: a }));
    return items.filter((it) => !it.unresolved).map((it) => ({ kind, key: trackKey(it), name: trackTitle(it) }));
  }, [kind, items, playlists]);
  const needle = q.trim().toLowerCase();
  const shown = needle ? options.filter((o) => o.name.toLowerCase().includes(needle)) : options;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Keep Offline</DialogTitle>
        </DialogHeader>
        <div className="flex min-w-0 flex-col gap-3">
          <SegmentedControl<Kind> size="sm" aria-label="What to keep" options={KINDS} value={kind} onValueChange={setKind} />
          <Input size="sm" type="search" aria-label="Find" placeholder="Find a track" value={q} onChange={(e) => setQ(e.target.value)} leading={<Search aria-hidden className="relative z-[1] size-4" />} />
          <div className="flex max-h-[min(22rem,55dvh)] min-w-0 flex-col overflow-y-auto">
            {shown.length === 0 && <p className="m-0 py-3 text-sm text-muted">Nothing here.</p>}
            {shown.map((o) => {
              const on = kept.some((k) => sameKept(k, o));
              return (
                <label key={o.key} className="flex min-h-10 min-w-0 cursor-pointer items-center gap-3 rounded-ui px-2 hover:bg-surface-hover">
                  <Checkbox size="sm" checked={on} onCheckedChange={() => void toggleKeep(o)} aria-label={`Keep ${o.name} offline`} />
                  <span className="min-w-0 flex-1 truncate text-sm">{o.name}</span>
                </label>
              );
            })}
          </div>
        </div>
        <DialogFooter>
          <Button variant="primary" onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
