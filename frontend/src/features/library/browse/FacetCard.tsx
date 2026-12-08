import { facetName, isNone } from "./facets";
import { keepTooltipShut } from "@/app/keepTooltipShut";
import { useState, type ReactNode } from "react";
import { Pin, PinOff } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, MediaCard, Tooltip } from "my-you-eye";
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
 * menu is anchored to an invisible point at the tile's corner; a click still opens the group. A round pin sits on the
 * cover's corner (H1/H2): on a computer it appears on hover; a pinned card shows it filled always (phones too, where
 * long-press pins).
 */
export function FacetCard({ field, value, className, cover, circular, badge, badgePlacement, fallbackIcon, onOpen }: Props) {
  const [menu, setMenu] = useState(false);
  const pinned = useIsPinned(field, value);
  const hold = useLongPress(() => { if (!isNone(value)) setMenu(true); });
  return (
    <div data-facet-card data-flip={value} className={`group relative select-none [-webkit-touch-callout:none] ${className}`} onContextMenu={(e) => { e.preventDefault(); setMenu(true); }} {...hold}>
      <MediaCard
        title={facetName(field, value)} coverBadge={badge} coverBadgePlacement={badgePlacement} cover={cover}
        shape={circular ? "circle" : "square"} fallbackIcon={fallbackIcon} onSelect={onOpen}
      />
      {!isNone(value) && (<>
      <Tooltip content={pinned ? "Unpin from Sidebar" : "Pin to Sidebar"}>
        <button
          type="button" aria-label={pinned ? `Unpin ${value} from Sidebar` : `Pin ${value} to Sidebar`} aria-pressed={pinned}
          onClick={(e) => { e.stopPropagation(); togglePin({ field, value }); }}
          onPointerDown={(e) => e.stopPropagation()}
          // Inside the cover's corner (the cover sits 9 px into the card; a round artist cover further in, where its edge
          // is), 26 px, so it never touches the cover's border.
          className={`absolute z-10 grid size-[26px] cursor-pointer place-items-center rounded-full transition-opacity duration-(--duration-fast) focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring [&>svg]:size-3.5 ${
            circular ? "right-[26px] top-[26px]" : "right-[15px] top-[15px]"
          } ${
            pinned
              ? "bg-primary text-primary-fg"
              : "pointer-events-none bg-bg/70 text-fg opacity-0 hover:bg-bg group-hover:pointer-events-auto group-hover:opacity-100"
          }`}
        >
          <Pin aria-hidden className={pinned ? "fill-current" : undefined} />
        </button>
      </Tooltip>
      <DropdownMenu open={menu} onOpenChange={setMenu}>
        <DropdownMenuTrigger asChild>
          <span aria-hidden tabIndex={-1} className="pointer-events-none absolute left-1/2 top-1/2 size-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent onCloseAutoFocus={keepTooltipShut} align="center">
          <DropdownMenuItem onSelect={() => togglePin({ field, value })}>
            {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />} {pinned ? "Unpin from Sidebar" : "Pin to Sidebar"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      </>)}
    </div>
  );
}
