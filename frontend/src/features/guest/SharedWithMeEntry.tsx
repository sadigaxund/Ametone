import { keepTooltipShut } from "@/app/keepTooltipShut";
import { useEffect, useState } from "react";
import { Copy, EllipsisVertical, Link2, Trash2, X } from "lucide-react";
import { Button, Separator, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, MediaRow, Tooltip } from "my-you-eye";
import { toastError, toastInfo } from "@/app/toast";
import { RowLink, stopRow } from "@/features/library/RowLink";
import { useLongPress } from "@/features/library/useLongPress";
import { GroupHeading } from "@/features/library/GroupHeading";
import { linkKey, shareAddress, type GuestLink } from "./link";
import { checkSavedLinks, isEnded, removeLink, useSharedWithMe, type SavedLink } from "./sharedWithMe";

function left(x: SavedLink): string {
  if (isEnded(x)) return "Ended";
  if (!x.endsAt) return "∞";
  const h = (x.endsAt * 1000 - Date.now()) / 3_600_000;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} days`;
}

async function copy(x: SavedLink) {
  try {
    await navigator.clipboard.writeText(shareAddress(x));
    toastInfo("Link copied");
  } catch {
    toastError("Could not copy the link.");
  }
}

/** A link in Shared with Me (W1): its picture, name and time left; an ended one greys out as Ended with ×. */
export function SharedWithMeEntry({ x, active, onOpen }: { x: SavedLink; active: boolean; onOpen: () => void }) {
  const [menu, setMenu] = useState(false);
  const hold = useLongPress(() => setMenu(true));
  const ended = isEnded(x);
  return (
    <div onContextMenu={(e) => { e.preventDefault(); setMenu(true); }} {...hold}>
      <RowLink label={x.title} active={active} onOpen={onOpen}>
        <MediaRow
          size="sm" title={x.title} cover={x.cover ?? undefined} meta={left(x)} active={active}
          fallbackIcon={<Link2 aria-hidden />} className={`min-w-0 ${ended ? "opacity-60" : ""}`}
          actions={
            <span className="flex items-center" onClick={stopRow} onKeyDown={stopRow}>
              {ended ? (
                <Tooltip content="Remove">
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${x.title}`} onClick={() => removeLink(x)}><X aria-hidden /></Button>
                </Tooltip>
              ) : (
                <DropdownMenu open={menu} onOpenChange={setMenu}>
                  <Tooltip content="Actions">
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${x.title}`}><EllipsisVertical aria-hidden /></Button>
                    </DropdownMenuTrigger>
                  </Tooltip>
                  <DropdownMenuContent onCloseAutoFocus={keepTooltipShut} align="end">
                    <DropdownMenuItem onSelect={() => void copy(x)}><Copy aria-hidden /> Copy Link</DropdownMenuItem>
                    <DropdownMenuItem destructive onSelect={() => removeLink(x)}><Trash2 aria-hidden /> Remove from Shared with Me</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </span>
          }
        />
      </RowLink>
    </div>
  );
}

/** The sidebar's Shared with Me group (W1): only while something is saved. */
export function SharedWithMeGroup({ current, onOpen }: { current: GuestLink | null; onOpen: (l: GuestLink) => void }) {
  const saved = useSharedWithMe((s) => s.links);
  useEffect(checkSavedLinks, []); // once per start: has any of them ended?
  if (!saved.length) return null;
  return (
    <>
      <Separator className="my-1" />
      <GroupHeading title="Shared with Me" />
      {saved.map((x) => (
        <SharedWithMeEntry key={linkKey(x)} x={x} active={!!current && linkKey(current) === linkKey(x)} onOpen={() => onOpen(x)} />
      ))}
    </>
  );
}
