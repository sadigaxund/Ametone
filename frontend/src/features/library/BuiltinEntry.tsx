import { useState, type ReactNode } from "react";
import { ArrowDownToLine, Play, Shuffle } from "lucide-react";
import { DropdownMenuItem } from "my-you-eye";
import type { LibraryItem } from "@/api";
import { playList, playShuffled } from "@/features/player";
import { toggleKeep, useIsKept, useKeepAvailable } from "@/features/offline/keep";
import type { KeptItem } from "@/features/offline/prefs";
import { MenuButton } from "./MenuSheet";
import type { MenuAction } from "./trackMenuModel";
import { useLongPress } from "./useLongPress";

interface Props {
  title: string;
  icon: ReactNode;
  tracks: LibraryItem[];
  /** Offered as Keep Offline where the list's header has it (Favorites). */
  keep?: KeptItem;
  /** The row, given its end slot (an empty box the menu opens from on a right-click or a long press). */
  children: (slot: ReactNode) => ReactNode;
}

/** A built-in sidebar row (Favorites, On This Device): right-click or long press opens what its header offers. */
export function BuiltinEntry({ title, icon, tracks, keep, children }: Props) {
  const [menu, setMenu] = useState(false);
  const hold = useLongPress(() => setMenu(true));
  const canKeep = useKeepAvailable();
  const kept = useIsKept(keep?.kind ?? "favorites", keep?.key ?? "");
  const actions: MenuAction[] = [
    { label: "Play", icon: <Play aria-hidden />, disabled: !tracks.length, onSelect: () => playList(tracks, 0, title) },
    { label: "Shuffle", icon: <Shuffle aria-hidden />, disabled: !tracks.length, onSelect: () => playShuffled(tracks, title) },
    ...(keep && canKeep ? [{ label: kept ? "Don't Keep" : "Keep Offline", icon: <ArrowDownToLine aria-hidden />, onSelect: () => void toggleKeep(keep) }] : []),
  ];
  return (
    <div
      className="select-none [-webkit-touch-callout:none]"
      onContextMenu={(e) => { e.preventDefault(); setMenu(true); }}
      {...hold}
    >
      {children(
        <MenuButton
          open={menu} onOpenChange={setMenu} label={`Actions for ${title}`}
          sheet={() => ({ title, sub: `${tracks.length} track${tracks.length === 1 ? "" : "s"}`, icon, big: actions, rest: [] })}
          trigger={<span aria-hidden className="pointer-events-none block size-6 shrink-0" />}
        >
          {actions.map((a) => <DropdownMenuItem key={a.label} disabled={a.disabled} onSelect={a.onSelect}>{a.icon} {a.label}</DropdownMenuItem>)}
        </MenuButton>,
      )}
    </div>
  );
}
