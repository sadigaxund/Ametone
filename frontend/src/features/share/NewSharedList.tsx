import { useMemo } from "react";
import { ChevronRight, Heart, ListMusic, Music, Search, User } from "lucide-react";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, EmptyState, Input, MediaRow, SegmentedControl, VirtualList } from "my-you-eye";
import { playlistCoverUrl, type LibraryItem, type PlaylistSummary } from "@/api";
import { AddTracksDialog } from "@/features/library/AddTracksDialog";
import { BROWSE_FIELDS, customKeys, facetsFor, isNone, itemsForFacet, kindLabel } from "@/features/library/browse/facets";
import { useFacetCovers } from "@/features/library/browse/useFacetCovers";
import { dynamicTracks, trackKey } from "@/features/library/filter";
import { openShare, type ShareTarget } from "./ShareDialog";
import { useChooser } from "./chooserStore";

interface Row {
  key: string;
  title: string;
  /** What it is, shown while a search looks through everything. */
  kind: string;
  count?: number;
  cover: string | null;
  icon: React.ReactNode;
  pick: () => void;
}

/** A small MediaRow with two lines, and the gap under it. */
const ROW_REM = 3.25;
const close = () => useChooser.setState({ open: false });
/** On to the Share dialog; its Back opens this again where you left it. */
const share = (target: ShareTarget) => {
  close();
  openShare(target, () => useChooser.setState({ open: true }));
};

/**
 * New Shared List (SHR-29, option A): first what to share (tracks picked one by one, Favorites, a playlist, or any
 * Browse group, pinned or not), found by tab or by a search through all of them, then the Share dialog.
 */
export function NewSharedList({ items, playlists }: { items: LibraryItem[]; playlists: PlaylistSummary[] }) {
  const s = useChooser();
  const { cover } = useFacetCovers();
  const tabs = useMemo(() => [
    { value: "lists", label: "Lists" }, ...BROWSE_FIELDS.map((f) => ({ value: f.field, label: f.label })),
    ...customKeys(items).sort((a, b) => a.localeCompare(b)).map((k) => ({ value: k, label: k })),
  ], [items]);
  const all = useMemo(() => {
    const lists: Row[] = [
      { key: "favorites", title: "Favorites", kind: "Your Favorites", count: items.filter((it) => it.favorite).length, cover: null, icon: <Heart aria-hidden />, pick: () => share({ kind: "favorites", ref: "", title: "Favorites" }) },
      ...playlists.map((p) => ({
        key: p.id, title: p.name, kind: "Playlist", count: p.kind === "dynamic" ? dynamicTracks(items, p.filters, p.sort).length : p.count,
        cover: p.has_cover ? playlistCoverUrl(p.id, p.updated_at, 96) : null, icon: <ListMusic aria-hidden />,
        pick: () => share({ kind: "playlist", ref: p.id, title: p.name }),
      })),
    ];
    const groups = new Map<string, Row[]>([["lists", lists]]);
    for (const { value: field } of tabs.slice(1)) {
      groups.set(field, facetsFor(items, field).filter((f) => !isNone(f.value)).map((f) => ({
        key: `${field}\u0000${f.value}`, title: f.value, kind: kindLabel(field), count: f.count, cover: cover(field, f),
        icon: field === "artist" ? <User aria-hidden /> : <Music aria-hidden />,
        pick: () => share({ kind: "group", ref: `${field}\u0000${f.value}`, title: f.value, trackIds: itemsForFacet(items, field, f.value).map(trackKey) }),
      })));
    }
    return groups;
  }, [items, playlists, tabs, cover]);

  const words = s.q.toLowerCase().split(/\s+/).filter(Boolean);
  const searching = words.length > 0;
  const rows = searching ? [...all.values()].flat().filter((r) => words.every((w) => r.title.toLowerCase().includes(w))) : all.get(s.tab) ?? [];
  const pickTracks: Row = { key: "pick", title: "Pick Tracks", kind: "Choose them one by one", cover: null, icon: <Music aria-hidden />, pick: () => useChooser.setState({ step: "pick" }) };
  const shown = !searching && s.tab === "lists" ? [pickTracks, ...rows] : rows;

  if (!s.open) return null;
  const rowHeight = ROW_REM * parseFloat(getComputedStyle(document.documentElement).fontSize); // follows Interface Size
  if (s.step === "pick") {
    return (
      <AddTracksDialog
        heading="Pick Tracks" confirm={() => "Next"} has={[]} already="" picked={s.picked} onPicked={(picked) => useChooser.setState({ picked })}
        onBack={() => useChooser.setState({ step: "choose" })} onClose={close}
        onAdd={async (ids) => share({ kind: "tracks", ref: "", title: "Shared Tracks", trackIds: ids })}
      />
    );
  }
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      {/* On a touch screen the search is not focused: the keyboard would cover half of what there is to choose. */}
      <DialogContent size="md" onOpenAutoFocus={(e) => { if (matchMedia("(hover: none)").matches) e.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>New Shared List</DialogTitle>
          <DialogDescription className="sr-only">Choose what to share.</DialogDescription>
        </DialogHeader>
        <div className="flex min-w-0 flex-col gap-3">
          <Input aria-label="Search everything" placeholder="Search everything" leading={<Search aria-hidden className="size-4" />} value={s.q} onChange={(e) => useChooser.setState({ q: e.target.value })} />
          {/* One height whatever is shown, so the dialog does not jump between tabs and searches. */}
          <div className="flex h-[min(26rem,55vh)] min-h-0 min-w-0 flex-col gap-2">
            {!searching && <SegmentedControl size="sm" scrollable fade className="shrink-0" aria-label="What to share" options={tabs} value={s.tab} onValueChange={(tab) => useChooser.setState({ tab })} />}
            {shown.length === 0 && <EmptyState title={searching ? "Nothing found" : "Nothing here yet"} />}
            <VirtualList
              key={searching ? "search" : s.tab} className="min-h-0 flex-1" items={shown} rowHeight={rowHeight} getKey={(r: Row) => r.key}
              renderRow={(r: Row) => (
                <MediaRow
                  size="sm" title={r.title} subtitle={searching || r.key === "pick" ? r.kind : undefined} cover={r.cover} fallbackIcon={r.icon}
                  meta={r.count} actions={<ChevronRight aria-hidden className="size-4 text-muted" />} onSelect={r.pick}
                />
              )}
            />
          </div>
        </div>
        <DialogFooter><Button variant="ghost" onClick={close}>Cancel</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
