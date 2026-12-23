import { create } from "zustand";
import { Heart, ListEnd, ListPlus, ListStart, Music, SquareCheck } from "lucide-react";
import { Button, Drawer, DrawerContent, DrawerHeader, DrawerTitle, Image, Separator } from "my-you-eye";
import { listCover } from "@/features/offline/pictureStore";
import { artistText, type LibraryItem } from "@/api";
import { enqueue, playNext } from "@/features/player";
import { useBackToClose } from "@/util/useBackToClose";
import { MissingNote } from "./Missing";
import { openAddTo } from "./AddToSheet";
import { toggleFav } from "./trackActions";
import type { AddToModel, MenuAction } from "./trackMenuModel";

interface Sheet {
  item: LibraryItem;
  name: string;
  onPick?: () => void;
  addTo: AddToModel | null;
  rest: MenuAction[];
  danger: MenuAction | null;
  /** Its file is not found: that is said instead of the big buttons. */
  missing: boolean;
  /** Only `rest`, without the big buttons (the player's menu). */
  plain?: boolean;
}

const useSheet = create<{ open: boolean; s: Sheet | null; from: HTMLElement | null }>(() => ({ open: false, s: null, from: null }));
/** Open a track's menu as a sheet (phones). */
export const openTrackSheet = (s: Sheet) =>
  useSheet.setState({ open: true, s, from: document.activeElement instanceof HTMLElement ? document.activeElement : null });
const close = () => useSheet.setState({ open: false });

/** A track's menu on a phone (LIB-52): the track, four big buttons, then a short list. An action or a drag down closes
 *  it. Computers have a dropdown (RowMenu); both read `useTrackMenu`. */
export function TrackSheet() {
  const { open, s } = useSheet();
  useBackToClose(open, close);
  const act = (fn: () => void) => () => { close(); fn(); };
  const big = (label: string, full: string, icon: React.ReactNode, fn: () => void) => (
    <Button key={label} type="button" aria-label={full} variant="secondary" className="h-auto min-w-0 flex-1 flex-col gap-1 px-1 py-3 text-xs" onClick={act(fn)}>
      {icon}
      <span className="max-w-full truncate">{label}</span>
    </Button>
  );
  const row = (a: MenuAction) => (
    <Button key={a.label} type="button" variant={a.destructive ? "ghost-danger" : "ghost"} className="w-full justify-start" disabled={a.disabled} onClick={act(a.onSelect)}>
      {a.icon} {a.label}
    </Button>
  );
  const line = (key: string) => <Separator key={key} className="my-1" />;
  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DrawerContent
        side="bottom" dragArea="content" size="auto" showClose={false} aria-describedby={undefined}
        // Back to the ⋮ it was opened from (it has no trigger of its own).
        onCloseAutoFocus={(e) => {
          const from = useSheet.getState().from;
          if (from?.isConnected) {
            e.preventDefault();
            from.focus();
          }
        }}
      >
        {s && (
          <>
            {/* No line under the header: the big buttons sit close under the track. */}
            <DrawerHeader divider={false}>
              <div className="flex min-w-0 items-center gap-3">
                {/* No cover, or one that fails: the note, as in the rows and the player. */}
                <Image src={listCover(s.item)} alt="" aspect="square" radius="md" fallback={<Music aria-hidden className="size-1/3" />} className="size-12 shrink-0" />
                <div className="min-w-0">
                  <DrawerTitle className="truncate">{s.name}</DrawerTitle>
                  <p className="m-0 truncate text-sm text-muted">{artistText(s.item) || "No Artist"}</p>
                </div>
              </div>
            </DrawerHeader>
            <div className="flex max-h-[65dvh] min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-3 pb-4">
              {s.missing ? <div className="px-1"><MissingNote item={s.item} /></div> : !s.plain && <div className="flex gap-2">
                {big("Next", "Play Next", <ListStart aria-hidden />, () => playNext(s.item))}
                {big("Queue", "Add to Queue", <ListEnd aria-hidden />, () => enqueue(s.item))}
                {!s.item.unresolved && big(s.item.favorite ? "Unfavorite" : "Favorite", s.item.favorite ? "Unfavorite" : "Favorite", <Heart aria-hidden className={s.item.favorite ? "fill-current" : undefined} />, () => void toggleFav(s.item))}
                {s.addTo && big("Add", s.addTo.label, <ListPlus aria-hidden />, () => {
                  // After the sheet's own Back entry is gone, or its Back pop would close this sheet too.
                  const to = s.addTo!;
                  setTimeout(() => openAddTo(to), 200);
                })}
              </div>}
              <div className="flex flex-col gap-0.5">
                {s.onPick && !s.missing && [row({ label: "Select", icon: <SquareCheck aria-hidden />, onSelect: s.onPick }), s.rest.length > 0 && line("after-select")]}
                {s.rest.map((a, i) => [row(a), a.endsGroup && i < s.rest.length - 1 && line(`after-${a.label}`)])}
                {s.danger && [!s.missing && line("before-danger"), row(s.danger)]}
              </div>
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
