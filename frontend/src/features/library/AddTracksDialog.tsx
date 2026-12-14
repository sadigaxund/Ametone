import { useMemo, useState } from "react";
import { ArrowLeft, Check, Search } from "lucide-react";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, MediaRow } from "my-you-eye";
import { trackCoverUrl, artistText, trackTitle, type LibraryItem } from "@/api";
import { toastFail } from "@/app/toastFail";
import { useLibrary } from "./data";
import { trackKey } from "./filter";

const addLabel = (n: number) => (n ? `Add ${n} Track${n === 1 ? "" : "s"}` : "Add Tracks");

/** A dialog's title, with Back before it when the dialog is one step of a longer way. */
export function BackTitle({ onBack, children }: { onBack?: () => void; children: React.ReactNode }) {
  if (!onBack) return <DialogTitle>{children}</DialogTitle>;
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Button variant="ghost" size="icon-sm" className="-ml-2 shrink-0" aria-label="Back" onClick={onBack}><ArrowLeft aria-hidden /></Button>
      <DialogTitle className="min-w-0">{children}</DialogTitle>
    </div>
  );
}

/**
 * Add Tracks: pick tracks from the whole library (found by title, subtitle, artist or album); those already in the
 * list show a check and can't be added twice. Used by manual playlists, Shared lists, and for the tracks of a new one.
 */
export function AddTracksDialog({ title, heading = `Add Tracks to “${title}”`, confirm = addLabel, has, already, picked: given, onPicked, onBack, onAdd, onClose }: {
  /** The list's name, in the title. */
  title?: string;
  /** Another title, and the last button's words for `n` picked tracks. */
  heading?: string;
  confirm?: (n: number) => string;
  /** The picks kept outside the dialog, and a Back button: one step of a longer way. */
  picked?: string[];
  onPicked?: (ids: string[]) => void;
  onBack?: () => void;
  /** Track ids (track_id) already in the list. */
  has: string[];
  /** The hint on a track already in it, e.g. "Already in this playlist". */
  already: string;
  onAdd: (ids: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const { items } = useLibrary();
  const [q, setQ] = useState("");
  const [own, setOwn] = useState<string[]>([]);
  const picked = given ?? own;
  const [busy, setBusy] = useState(false);
  const inList = useMemo(() => new Set(has), [has]);
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((it: LibraryItem) => {
      const text = `${it.title} ${it.subtitle ?? ""} ${it.artists.join(" ")} ${it.album ?? ""}`.toLowerCase();
      return words.every((w) => text.includes(w));
    }).slice(0, 200);
  }, [items, q]);
  const toggle = (id: string) => (onPicked ?? setOwn)(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  const add = async () => {
    setBusy(true);
    try {
      await onAdd(picked);
      onClose();
    } catch (e) {
      toastFail("Could not add those tracks", "Add tracks failed", e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <BackTitle onBack={onBack}>{heading}</BackTitle>
          <DialogDescription className="sr-only">Pick tracks from your library.</DialogDescription>
        </DialogHeader>
        <Input aria-label="Find a track" placeholder="Find a track" leading={<Search aria-hidden className="size-4" />} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex max-h-[min(24rem,55vh)] min-h-0 flex-col gap-0.5 overflow-y-auto">
          {shown.map((it) => {
            const id = trackKey(it);
            const there = inList.has(id);
            const on = there || picked.includes(id);
            return (
              <MediaRow
                key={it.id} size="sm" title={trackTitle(it)} titleSuffix={it.subtitle || undefined} subtitle={artistText(it)} cover={trackCoverUrl(it, 96)}
                active={on} onSelect={there ? undefined : () => toggle(id)}
                hint={there ? already : undefined}
                meta={on ? <Check aria-hidden className="size-4 text-primary" /> : undefined}
              />
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!picked.length} onClick={() => void add()}>
            {confirm(picked.length)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
