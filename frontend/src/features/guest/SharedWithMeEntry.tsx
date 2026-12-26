import { useEffect, useState } from "react";
import { Copy, EllipsisVertical, Link2, Trash2, X } from "lucide-react";
import { Button, Separator, DropdownMenuItem, MediaRow, Tooltip } from "my-you-eye";
import { confirm } from "@/app/confirm";
import { MenuButton } from "@/features/library/MenuSheet";
import { toastError, toastInfo } from "@/app/toast";
import { stopRow } from "@/features/library/stopRow";
import { useLongPress } from "@/features/library/useLongPress";
import { GroupHeading } from "@/features/library/GroupHeading";
import { linkKey, shareAddress, type GuestLink } from "./link";
import { checkSavedLinks, isEnded, removeLink, useSharedWithMe, type SavedLink } from "./sharedWithMe";
import { copyText } from "@/util/copyText";

function left(x: SavedLink): string {
  if (isEnded(x)) return "Ended";
  if (!x.endsAt) return "∞";
  const h = (x.endsAt * 1000 - Date.now()) / 3_600_000;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} days`;
}

async function copy(x: SavedLink) {
  try {
    await copyText(shareAddress(x));
    toastInfo("Link copied");
  } catch {
    toastError("Could not copy the link");
  }
}

/** A link in Shared with Me (W1): its picture, name and time left; an ended one greys out as Ended with ×. */
export function SharedWithMeEntry({ x, active, onOpen }: { x: SavedLink; active: boolean; onOpen: () => void }) {
  const [menu, setMenu] = useState(false);
  const hold = useLongPress(() => setMenu(true));
  const ended = isEnded(x);
  const remove = () => void confirm({ title: `Remove "${x.title}"?`, description: "It leaves this device's list. Its link brings it back while it works.", confirmLabel: "Remove", destructive: true })
    .then((ok) => { if (ok) removeLink(x); });
  return (
    <div onContextMenu={(e) => { e.preventDefault(); setMenu(true); }} {...hold}>
      <MediaRow
      onSelect={onOpen}
        size="sm" title={x.title} cover={x.cover ?? undefined} meta={left(x)} active={active}
        fallbackIcon={<Link2 aria-hidden />} className={`min-w-0 ${ended ? "opacity-60" : ""}`}
        actions={
          <span className="flex items-center" onClick={stopRow} onKeyDown={stopRow}>
            {ended ? (
              <Tooltip content="Remove">
                <Button variant="ghost" size="icon-sm" aria-label={`Remove ${x.title}`} onClick={remove}><X aria-hidden /></Button>
              </Tooltip>
            ) : (
              <MenuButton
                open={menu} onOpenChange={setMenu} tip="Actions"
                sheet={() => ({
                  title: x.title, sub: `Shared with you · ${left(x)}`, cover: x.cover, icon: <Link2 aria-hidden />, rest: [],
                  big: [{ label: "Copy Link", icon: <Copy aria-hidden />, onSelect: () => void copy(x) }], danger: { label: "Remove", icon: <Trash2 aria-hidden />, onSelect: remove },
                })}
                trigger={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${x.title}`}><EllipsisVertical aria-hidden /></Button>}
              >
                <DropdownMenuItem onSelect={() => void copy(x)}><Copy aria-hidden /> Copy Link</DropdownMenuItem>
                <DropdownMenuItem destructive onSelect={remove}><Trash2 aria-hidden /> Remove</DropdownMenuItem>
              </MenuButton>
            )}
          </span>
        }
      />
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
