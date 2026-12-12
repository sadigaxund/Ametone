import { useState } from "react";
import { create } from "zustand";
import { Link2, ListMusic, Plus } from "lucide-react";
import { Button, Drawer, DrawerContent, DrawerHeader, DrawerTitle, Input } from "my-you-eye";
import { useBackToClose } from "@/util/useBackToClose";
import { useDragToClose } from "@/util/useDragToClose";
import { toastFail } from "@/app/toastFail";

/** One place a track can go: a playlist or a Shared list. */
export interface AddToEntry {
  key: string;
  label: string;
  /** Shown instead of a tap target (the track is already there). */
  note?: string;
  onSelect: () => void;
}

interface AddTo {
  open: boolean;
  /** "Add “Midnight Ferry” To". */
  title: string;
  /** Under the title ("Uploads it first"). */
  sub?: string;
  playlists: AddToEntry[];
  shared: AddToEntry[];
  /** New Playlist: make it with this name, then add the track. */
  onCreate?: (name: string) => Promise<unknown>;
}

const useAddTo = create<AddTo>(() => ({ open: false, title: "", playlists: [], shared: [] }));

/** Open the sheet (a track menu's "Add To" on a phone). */
export const openAddTo = (v: Omit<AddTo, "open">) => useAddTo.setState({ ...v, open: true });
const close = () => useAddTo.setState({ open: false });

/**
 * "Add To" on a phone (mock A, owner 2026-12-08): a sheet from the bottom instead of a submenu beside the menu, which
 * ran off a phone's screen with long playlist names. New Playlist, then the playlists, then the Shared lists, full
 * width, scrolling when long. It closes like the track menu: a drag down from anywhere, no × (owner 2026-12-12). Computers keep the submenu (RowMenu).
 */
export function AddToSheet() {
  const s = useAddTo();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useBackToClose(s.open, close);
  const shut = () => { close(); setNaming(false); setName(""); };
  const dragRef = useDragToClose(shut);
  const pick = (e: AddToEntry) => {
    close();
    e.onSelect();
  };
  const createNamed = async () => {
    if (!name.trim() || !s.onCreate) return;
    setBusy(true);
    try {
      await s.onCreate(name.trim());
      close();
      setNaming(false);
      setName("");
    } catch (e) {
      toastFail("Could not make the playlist", "New playlist failed", e);
    } finally {
      setBusy(false);
    }
  };
  const row = (e: AddToEntry, icon: React.ReactNode) => (
    <Button key={e.key} type="button" variant="ghost" className="w-full justify-start" disabled={!!e.note} onClick={() => pick(e)}>
      {icon}
      <span className="min-w-0 flex-1 truncate text-left">{e.label}</span>
      {e.note && <span className="shrink-0 text-xs text-muted">{e.note}</span>}
    </Button>
  );
  return (
    <Drawer open={s.open} onOpenChange={(o) => { if (!o) shut(); }}>
      <DrawerContent side="bottom" size="auto" showClose={false} aria-describedby={undefined}>
        <DrawerHeader>
          <DrawerTitle>{s.title}</DrawerTitle>
          {s.sub && <p className="m-0 text-sm text-muted">{s.sub}</p>}
        </DrawerHeader>
        <div ref={dragRef} className="flex max-h-[60dvh] min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain px-3 pb-4">
          {s.onCreate && (naming ? (
            <form className="flex items-center gap-2 px-1 py-1" onSubmit={(e) => { e.preventDefault(); void createNamed(); }}>
              <Input autoFocus aria-label="New playlist name" placeholder="Playlist name" value={name} onChange={(e) => setName(e.target.value)} className="flex-1" />
              <Button type="submit" variant="primary" size="sm" loading={busy} disabled={!name.trim()}>Create</Button>
            </form>
          ) : (
            <Button type="button" variant="ghost" className="w-full justify-start" onClick={() => setNaming(true)}>
              <Plus aria-hidden /> New Playlist
            </Button>
          ))}
          {s.playlists.length > 0 && <p className="m-0 px-3 pt-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted">Playlists</p>}
          {s.playlists.map((e) => row(e, <ListMusic aria-hidden />))}
          {s.shared.length > 0 && <p className="m-0 px-3 pt-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted">Shared</p>}
          {s.shared.map((e) => row(e, <Link2 aria-hidden />))}
          {!s.onCreate && !s.playlists.length && !s.shared.length && <p className="m-0 px-3 py-2 text-sm text-muted">No playlists yet.</p>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
