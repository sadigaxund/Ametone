import { facetName, isNone } from "./facets";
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

/** One Browse tile. Right-click or a long press opens its menu, anchored to a point at the tile's corner. The round pin
 *  shows on hover; a pinned tile has a pin before its name (`data-pinned`, app.css). */
export function FacetCard({ field, value, className, cover, circular, badge, badgePlacement, fallbackIcon, onOpen }: Props) {
  const [menu, setMenu] = useState(false);
  const pinned = useIsPinned(field, value);
  const hold = useLongPress(() => { if (!isNone(value)) setMenu(true); });
  return (
    <div data-flip={value} data-pinned={pinned || undefined} className={`group @container relative select-none [-webkit-touch-callout:none] ${className}`} onContextMenu={(e) => { e.preventDefault(); setMenu(true); }} {...hold}>
      <MediaCard
        title={facetName(field, value)} coverBadge={badge} coverBadgePlacement={badgePlacement} cover={cover}
        shape={circular ? "circle" : "square"} align="center" fallbackIcon={fallbackIcon} onSelect={onOpen}
      />
      {!isNone(value) && (<>
      <Tooltip content={pinned ? "Unpin from Sidebar" : "Pin to Sidebar"}>
        <button
          type="button" aria-label={pinned ? `Unpin ${value} from Sidebar` : `Pin ${value} to Sidebar`} aria-pressed={pinned}
          onClick={(e) => { e.stopPropagation(); togglePin({ field, value }); }}
          onPointerDown={(e) => e.stopPropagation()}
          // 26 px, inside the cover's corner (the cover sits 0.5rem + 1 px into the card). On a round cover it sits 2 px inside the
          // edge at any size: the edge is 14.65% of the width in from the corner.
          className={`absolute z-10 grid size-[26px] cursor-pointer place-items-center rounded-full transition-opacity duration-(--duration-fast) focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring [&>svg]:size-3.5 ${
            circular ? "right-[calc(14.65cqw+0.3535rem-1.7px)] top-[calc(14.65cqw+0.3535rem-1.7px)]" : "right-[calc(0.5rem+7px)] top-[calc(0.5rem+7px)]"
          } ${
            `pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 ${pinned ? "bg-primary text-primary-fg" : "bg-bg/70 text-fg hover:bg-bg"}`
          }`}
        >
          <Pin aria-hidden className={pinned ? "fill-current" : undefined} />
        </button>
      </Tooltip>
      <DropdownMenu open={menu} onOpenChange={setMenu}>
        <DropdownMenuTrigger asChild>
          <span aria-hidden tabIndex={-1} className="pointer-events-none absolute left-1/2 top-1/2 size-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center">
          <DropdownMenuItem onSelect={() => togglePin({ field, value })}>
            {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />} {pinned ? "Unpin" : "Pin"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      </>)}
    </div>
  );
}
