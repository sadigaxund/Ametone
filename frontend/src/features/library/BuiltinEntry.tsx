import { useState, type ReactNode } from "react";
import { ArrowDownToLine, Play, Shuffle } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "my-you-eye";
import type { LibraryItem } from "@/api";
import { playList, playShuffled } from "@/features/player";
import { toggleKeep, useIsKept, useKeepAvailable } from "@/features/offline/keep";
import type { KeptItem } from "@/features/offline/prefs";
import { useLongPress } from "./useLongPress";

interface Props {
  title: string;
  tracks: LibraryItem[];
  /** Offered as Keep Offline where the list's header has it (Favorites). */
  keep?: KeptItem;
  /** The row, given its end slot (an empty box the menu opens from on a right-click or a long press). */
  children: (slot: ReactNode) => ReactNode;
}

/** A built-in sidebar row (Favorites, On This Device): right-click or long press opens what its header offers. */
export function BuiltinEntry({ title, tracks, keep, children }: Props) {
  const [menu, setMenu] = useState(false);
  const hold = useLongPress(() => setMenu(true));
  const canKeep = useKeepAvailable();
  const kept = useIsKept(keep?.kind ?? "favorites", keep?.key ?? "");
  return (
    <div
      className="select-none [-webkit-touch-callout:none]"
      onContextMenu={(e) => { e.preventDefault(); setMenu(true); }}
      {...hold}
    >
      <DropdownMenu open={menu} onOpenChange={setMenu}>
        {children(
        <DropdownMenuTrigger asChild><span aria-hidden className="pointer-events-none block size-6 shrink-0" /></DropdownMenuTrigger>,
      )}
        <DropdownMenuContent align="end" aria-label={`Actions for ${title}`}>
          <DropdownMenuItem disabled={!tracks.length} onSelect={() => playList(tracks, 0, title)}><Play aria-hidden /> Play</DropdownMenuItem>
          <DropdownMenuItem disabled={!tracks.length} onSelect={() => playShuffled(tracks, title)}><Shuffle aria-hidden /> Shuffle</DropdownMenuItem>
          {keep && canKeep && (
            <DropdownMenuItem onSelect={() => void toggleKeep(keep)}>
              <ArrowDownToLine aria-hidden /> {kept ? "Stop Keeping Offline" : "Keep Offline"}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
