import { useMemo, useState } from "react";
import { Folder } from "lucide-react";
import { Badge, Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "my-you-eye";
import { canDeleteOriginals } from "@/features/download/phone/deleteOriginals";
import { DeleteAfterSwitch } from "@/features/download/phone/DeleteAfterSwitch";
import { useImportReview, type ReviewChoices, type ReviewItem } from "@/stores/importReview";

const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(0.1, n / 1e6).toFixed(1)} MB`);
const STATE = { ready: "Ready", needs: "Needs Details", already: "Already in Library" } as const;

/**
 * The import review (docs/plan.md 15.4c): before a folder or several files go into the library, the files found,
 * grouped by folder and all ticked except those already in the library; Import copies the ticked ones.
 */
export function ImportReview() {
  const items = useImportReview((s) => s.items);
  const choices = useImportReview((s) => s.choices);
  return items && choices ? <Review key={items.map((i) => i.key).join("|")} items={items} choices={choices} /> : null;
}

function Review({ items, choices }: { items: ReviewItem[]; choices: ReviewChoices }) {
  const [ticked, setTicked] = useState(() => new Set(items.filter((i) => i.state !== "already").map((i) => i.key)));
  const [busy, setBusy] = useState(false);
  const groups = useMemo(() => {
    const m = new Map<string, ReviewItem[]>();
    for (const i of items) {
      const dir = i.path.includes("/") ? i.path.slice(0, i.path.lastIndexOf("/")) : "";
      m.set(dir, [...(m.get(dir) ?? []), i]);
    }
    return [...m.entries()];
  }, [items]);
  const chosen = items.filter((i) => ticked.has(i.key));
  const close = () => useImportReview.setState({ items: null, choices: null });
  const flip = (keys: string[], on: boolean) => setTicked((t) => { const n = new Set(t); for (const k of keys) { if (on) n.add(k); else n.delete(k); } return n; });
  // Add as They Are and Review Later work with the dialog open (it shows the progress); Review One by One closes it
  // first, since the editor opens on the first file.
  const go = async (act: (keys: string[]) => Promise<void>) => {
    setBusy(true);
    try { await act(chosen.map((i) => i.key)); } finally { setBusy(false); close(); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && close()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Import {items.length} File{items.length === 1 ? "" : "s"}</DialogTitle>
          <DialogDescription>Untick to leave out. Files without a title or artist go in as they are, shown as No Title or No Artist.</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[55vh] min-w-0 flex-col gap-3 overflow-y-auto pr-1">
          {groups.map(([dir, files]) => {
            const keys = files.map((f) => f.key), all = keys.every((k) => ticked.has(k));
            return (
              <div key={dir} className="flex min-w-0 flex-col gap-1">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <Checkbox size="sm" checked={all} onCheckedChange={() => flip(keys, !all)} aria-label={`All in ${dir || "this folder"}`} />
                  <Folder aria-hidden className="size-4 text-muted" /> <span className="truncate">{dir || "Loose Files"}</span>
                </label>
                {files.map((f) => (
                  <label key={f.key} className="flex min-w-0 items-center gap-2 pl-6 text-sm">
                    <Checkbox size="sm" checked={ticked.has(f.key)} onCheckedChange={() => flip([f.key], !ticked.has(f.key))} aria-label={f.path} />
                    <span className="min-w-0 flex-1 truncate">{f.path.slice(dir ? dir.length + 1 : 0)}</span>
                    {f.state && <Badge size="sm" tone="soft" variant={f.state === "ready" ? "primary" : f.state === "needs" ? "warning" : undefined}>{STATE[f.state]}</Badge>}
                    <span className="w-16 shrink-0 text-right text-xs text-muted tabular-nums">{mb(f.size)}</span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
        <DialogFooter className="flex-wrap items-center">
          <span className="mr-auto text-sm text-muted">{chosen.length} of {items.length} · {mb(chosen.reduce((a, i) => a + i.size, 0))}</span>
          {canDeleteOriginals() && <DeleteAfterSwitch />}
          <Button variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
          <Button variant="secondary" disabled={busy || !chosen.length} onClick={() => void go(choices.later)}>Review Later</Button>
          <Button variant="secondary" disabled={busy || !chosen.length} onClick={() => { const keys = chosen.map((i) => i.key); close(); void choices.each(keys); }}>Review One by One</Button>
          <Button variant="primary" loading={busy} disabled={!chosen.length} onClick={() => void go(choices.asIs)}>Add {chosen.length} as They Are</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
