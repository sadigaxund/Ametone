import { useState, type ReactNode } from "react";
import { Pin, PinOff } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, MediaCard } from "my-you-eye";
import { togglePin, useIsPinned } from "../pins";
import { useLongPress } from "../useLongPress";

interface Props {
  field: string;
  value: string;
  className: string;
  cover: string;
  circular: boolean;
  badge: ReactNode;
  badgePlacement: Parameters<typeof MediaCard>[0]["coverBadgePlacement"];
  fallbackIcon: ReactNode;
  onOpen: () => void;
}

/**
 * One Browse tile. Right-click (desktop) or press-and-hold (touch) opens its menu: Pin to Sidebar / Unpin (P1). The
 * menu is anchored to an invisible point at the tile's corner; a click still opens the group.
 */
export function FacetCard({ field, value, className, cover, circular, badge, badgePlacement, fallbackIcon, onOpen }: Props) {
  const [menu, setMenu] = useState(false);
  const pinned = useIsPinned(field, value);
  const hold = useLongPress(() => setMenu(true));
  return (
    <div className={`relative select-none [-webkit-touch-callout:none] ${className}`} onContextMenu={(e) => { e.preventDefault(); setMenu(true); }} {...hold}>
      <MediaCard
        title={value} coverBadge={badge} coverBadgePlacement={badgePlacement} cover={cover}
        shape={circular ? "circle" : "square"} fallbackIcon={fallbackIcon} onSelect={onOpen}
      />
      <DropdownMenu open={menu} onOpenChange={setMenu}>
        <DropdownMenuTrigger asChild>
          <span aria-hidden tabIndex={-1} className="pointer-events-none absolute left-1/2 top-1/2 size-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center">
          <DropdownMenuItem onSelect={() => togglePin({ field, value })}>
            {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />} {pinned ? "Unpin from Sidebar" : "Pin to Sidebar"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
