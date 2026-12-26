// Several songs looked up: what fits, what to check, what was not found; one list until Save or Discard.
import { useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronRight, ListX } from "lucide-react";
import { Button, Checkbox, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, EmptyState, ProgressRing, Tabs, TabsList, TabsTrigger } from "my-you-eye";
import { trackTitle, type LibraryItem, type PendingSong } from "@/api";
import { listCover } from "@/features/offline/pictureStore";
import { useLibrary } from "@/features/library/data";
import { savedDelimiter } from "@/stores/downloadMeta";
import { useBackToClose } from "@/util/useBackToClose";
import { ModeList, Two } from "../Choices";
import { Cover } from "../DetailRows";
import { useTagNames } from "../names";
import { applied, coverOf, mineOfTrack, patchOf, rowsOf, summary, type DetailRow } from "../plan";
import { SearchTab } from "../SearchTab";
import { closeDetails } from "../window";
import { choosePending, discardPending, savePending, stopPending, usePending } from "./pending";

type Tab = "good" | "check" | "none";
const TABS: [Tab, string][] = [["good", "Good"], ["check", "Check"], ["none", "Not Found"]];

interface Song {
  s: PendingSong;
  item: LibraryItem;
  rows: DetailRow[];
}

/** The answered songs with what each would get. */
function useSongs() {
  const p = usePending();
  const { items } = useLibrary();
  const { names, keys } = useTagNames();
  return useMemo(() => {
    const at = new Map(items.map((t) => [t.id, t]));
    return p.ids.flatMap((id): Song[] => {
      const s = p.songs[id], item = at.get(id);
      return s && item && ["good", "check", "none"].includes(s.state) ? [{ s, item, rows: rowsOf(s.found ?? null, mineOfTrack(item, s.mine_cover), p.mode, s.picks, names, keys) }] : [];
    });
  }, [p, items, names, keys]);
}

const toSave = ({ s, item, rows }: Song) => {
  const was = mineOfTrack(item);
  return { id: s.id, payload: patchOf(was, applied(was, rows), item.delimiter || savedDelimiter()), cover: coverOf(rows) };
};

function SongRow({ song: { s, item, rows }, onOpen }: { song: Song; onOpen: () => void }) {
  const name = trackTitle(item);
  return (
    <li className="flex min-w-0 items-center gap-3 py-1 pl-3">
      <Checkbox size="sm" checked={s.on} disabled={s.state === "none"} aria-label={name} onCheckedChange={(on) => void choosePending({ ids: [s.id], on: on === true })} />
      <button type="button" className="focus-ring flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-ui text-fg" aria-label={`Open ${name}`} onClick={onOpen}>
        <Cover src={listCover(item)} size="size-9" /><Two a={name} b={s.why || summary(rows)} />
        <span className="grid size-8 shrink-0 place-items-center"><ChevronRight aria-hidden className="size-4 text-muted" /></span>
      </button>
    </li>
  );
}

function List({ songs, onOpen }: { songs: Song[]; onOpen: (id: number) => void }) {
  const { ids, waiting, saving, mode } = usePending();
  const [tab, setTab] = useState<Tab>("good");
  const [busy, setBusy] = useState(false);
  const total = ids.length, of = (t: Tab) => songs.filter((x) => x.s.state === t);
  const list = of(tab), picked = list.filter((x) => x.s.on).length;
  const save = songs.filter((x) => x.s.on && x.rows.some((r) => r.on));
  const run = async (fn: () => Promise<boolean>) => { setBusy(true); const done = await fn(); setBusy(false); if (done) closeDetails(); };
  return (
    <>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex h-8 items-center gap-2.5 text-sm tabular-nums" aria-live="polite">
          {waiting ? <ProgressRing value={((total - waiting) / Math.max(1, total)) * 100} size="sm" label="Songs Searched" /> : <Check aria-hidden className="size-[1.125rem] text-success" />}
          <span>{waiting ? `${total - waiting} of ${total} songs searched` : `${total} song${total === 1 ? "" : "s"} searched`}</span>
          <Button type="button" variant="secondary" size="sm" className="ml-auto" disabled={!waiting} onClick={() => void stopPending()}>Stop</Button>
        </div>
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList fullWidth aria-label="Results">{TABS.map(([k, n]) => <TabsTrigger key={k} value={k}>{n} {of(k).length}</TabsTrigger>)}</TabsList>
        </Tabs>
        <div className="flex h-[min(24rem,46dvh)] min-w-0 flex-col gap-1">
          <div className="mb-1 flex h-10 shrink-0 items-center gap-3 rounded-ui bg-secondary pl-3 pr-2 text-sm">
            <Checkbox
              size="sm" checked={picked > 0 && picked === list.length ? true : picked ? "indeterminate" : false} disabled={tab === "none" || !list.length} aria-label="Select all"
              onCheckedChange={() => void choosePending({ ids: list.map((x) => x.s.id), on: picked < list.length })}
            />
            <span className="tabular-nums">{picked} of {list.length} selected</span>
            <ModeList mode={mode} disabled={tab === "none"} onChange={(m) => void choosePending({ mode: m })} />
          </div>
          {list.length
            ? <ul className="m-0 min-h-0 flex-1 list-none overflow-y-auto overscroll-contain p-0">{list.map((x) => <SongRow key={x.s.id} song={x} onOpen={() => onOpen(x.s.id)} />)}</ul>
            : <div className="grid min-h-0 flex-1 place-items-center"><EmptyState icon={<ListX aria-hidden />} title={waiting ? "Nothing Here Yet" : "Nothing Here"} /></div>}
        </div>
      </div>
      <DialogFooter className="mt-4 flex-row items-center justify-end">
        <Button type="button" variant="ghost" disabled={busy || !!saving} onClick={() => void run(discardPending)}>Discard</Button>
        <Button type="button" variant="primary" disabled={!save.length || !!waiting} loading={busy || !!saving} onClick={() => void run(() => savePending(save.map(toSave)))}>Save{save.length ? ` ${save.length}` : ""}</Button>
      </DialogFooter>
    </>
  );
}

export function ManyDialog() {
  const songs = useSongs();
  const mode = usePending((p) => p.mode);
  const [id, setId] = useState<number | null>(null);
  const open = songs.find((x) => x.s.id === id);
  const back = () => setId(null);
  useBackToClose(true, () => (open ? back() : closeDetails()));
  return (
    <Dialog open onOpenChange={(o) => !o && closeDetails()}>
      <DialogContent size="lg" aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()} onEscapeKeyDown={(e) => { if (open) { e.preventDefault(); back(); } }}>
        <DialogHeader>
          <DialogTitle className="flex min-w-0 items-center gap-2">
            {open && <Button type="button" variant="ghost" size="icon-sm" aria-label="Back to the list" className="-ml-2 shrink-0" onClick={back}><ArrowLeft aria-hidden /></Button>}
            <span className="min-w-0 truncate">{open ? trackTitle(open.item) : "Search Details"}</span>
          </DialogTitle>
        </DialogHeader>
        <div className="@container flex min-w-0 flex-col">
          {open ? (
            <SearchTab
              key={open.s.id} verb="Use" mode={mode} picks={open.s.picks} had={open.s.found} mine={mineOfTrack(open.item, open.s.mine_cover)}
              song={{ title: open.item.title ?? "", subtitle: open.item.subtitle ?? "", artists: open.item.artists ?? [], length: Math.round(open.item.duration ?? 0), track: open.item.id }}
              onCancel={back} onTake={(_rows, _mine, picks, found) => { void choosePending({ ids: [open.s.id], on: true, picks: { mode, ...picks }, found }); back(); }}
            />
          ) : <List songs={songs} onOpen={setId} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
