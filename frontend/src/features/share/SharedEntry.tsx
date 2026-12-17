import { useState } from "react";
import { EllipsisVertical, Heart, Link2 } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, MediaRow, Tooltip } from "my-you-eye";
import { shareImageUrl, type ShareLink } from "@/api";
import { stopRow } from "@/features/library/stopRow";
import { useLongPress } from "@/features/library/useLongPress";
import { SharedMenuItems } from "./actions";
import { FollowMark } from "./follow";
import { timeLeft } from "./links";

/** A Shared list in the Library sidebar: its image, name, time left, and the Shared actions in ⋮ (also right-click
 *  and long-press). */
export function SharedEntry({ s, active, onOpen }: { s: ShareLink; active: boolean; onOpen: () => void }) {
  const [menu, setMenu] = useState(false);
  const hold = useLongPress(() => setMenu(true));
  return (
    <div onContextMenu={(e) => { e.preventDefault(); setMenu(true); }} {...hold}>
      <MediaRow
      onSelect={onOpen}
        size="sm" title={s.title} cover={shareImageUrl(s, 96)} meta={s.follow ? <span className="flex items-center gap-1.5"><FollowMark /> {timeLeft(s)}</span> : timeLeft(s)} active={active}
        fallbackIcon={s.kind === "favorites" ? <Heart aria-hidden className="fill-current" /> : <Link2 aria-hidden />}
        className="min-w-0"
        data-ended={s.state === "ended" || undefined}
        actions={
          <span className="flex items-center" onClick={stopRow} onKeyDown={stopRow}>
            <DropdownMenu open={menu} onOpenChange={setMenu}>
              <Tooltip content="Shared actions">
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.title}`}><EllipsisVertical aria-hidden /></Button>
                </DropdownMenuTrigger>
              </Tooltip>
              <DropdownMenuContent align="end"><SharedMenuItems s={s} /></DropdownMenuContent>
            </DropdownMenu>
          </span>
        }
      />
    </div>
  );
}
