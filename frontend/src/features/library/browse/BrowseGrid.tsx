import { useRef } from "react";
import { ChevronDown, ChevronUp, LayoutGrid, Music, User } from "lucide-react";
import { Button, EmptyState, Badge, ScrollArea, Tooltip } from "my-you-eye";
import { useDragScroll } from "@/util/useDragScroll";
import type { LibraryItem } from "@/api";
import { BrowseTabs } from "./BrowseTabs";
import { FacetCard } from "./FacetCard";
import { facetsFor, type Facet } from "./facets";
import { useFacetCovers } from "./useFacetCovers";

interface Props {
  items: LibraryItem[];
  field: string;
  onField: (field: string) => void;
  onOpen: (facet: Facet) => void;
  /** The full grid (Show All) instead of one sideways row. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Cards in the row show this many before "Show All". */
const ROW_LIMIT = 12;

/**
 * Browse's cover row (merged Browse, mock section 2): tabs, then one sideways row of artists / albums / genres.
 * "Show All N" opens the full grid right here with the same card size; "Show Less" folds it back. Artist cards are round.
 */
export function BrowseGrid({ items, field, onField, onOpen, open, onOpenChange }: Props) {
  const { cover } = useFacetCovers();
  const rowRef = useRef<HTMLDivElement>(null);
  const all = facetsFor(items, field);
  const shown = open ? all : all.slice(0, ROW_LIMIT);
  useDragScroll(rowRef, !open && shown.length > 0); // mouse: drag or wheel scrolls the card row sideways (mock M1)
  const circular = field === "artist";
  const cards = shown.map((f) => (
    <FacetCard
      key={f.value}
      field={field}
      value={f.value}
      className={CARD_W}
      badge={<CoverCount n={f.count} />}
      badgePlacement={BADGE_PLACEMENT}
      cover={cover(field, f)}
      circular={circular}
      fallbackIcon={circular ? <User aria-hidden /> : <Music aria-hidden />}
      onOpen={() => onOpen(f)}
    />
  ));
  // Icon only, flipping down/up (user 2026-12-02: the "All 28" label was long and the number told nothing).
  const toggle = (
    <Tooltip content={open ? "Show as a row" : "Show as a grid"}>
      <Button variant="ghost" size="sm" aria-expanded={open} aria-label={open ? "Show as a row" : "Show as a grid"} onClick={() => onOpenChange(!open)}>
        {open ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
      </Button>
    </Tooltip>
  );
  return (
    <section aria-label="Browse" className="flex min-w-0 flex-col gap-3">
      {/* data-readable: the tabs and the chevron are backed as one full-width row (Auto readability). */}
      <div data-readable className="flex min-w-0 items-center gap-3">
        <div className="min-w-0 flex-1">
          <BrowseTabs items={items} field={field} onField={onField} />
        </div>
        {/* Always there and always works: a row or a grid on every tab, whatever the count (user 2026-12-02; the open/closed
            choice is shared by all tabs, so a tab under the row limit had no way back from a grid). */}
        <div className="ml-auto shrink-0">{toggle}</div>
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={<LayoutGrid aria-hidden />} title="Nothing to group yet" description="No saved track has a value for this tag." />
      ) : open ? (
        // Fixed card tracks (not 1fr), so the open grid keeps the row's card size. No row gap: each card's own padding
        // already spaces a title from the next cover. Titles centred under their covers (my-you-eye#146).
        <div data-browse-cards className="grid grid-cols-[repeat(auto-fill,6rem)] justify-between gap-x-3 sm:grid-cols-[repeat(auto-fill,9rem)]">
          {cards}
        </div>
      ) : (
        // pb-3: the scrollbar gets its own lane under the titles (an overlay scrollbar would otherwise draw over them).
        // The fade marks the edge that has more cards past it.
        <ScrollArea ref={rowRef} data-browse-cards orientation="horizontal" fade className="-mx-1 flex snap-x scroll-px-1 gap-3 px-1 pb-3">
          {cards}
        </ScrollArea>
      )}
    </section>
  );
}

/** Card width, the same in the row and the open grid: about 3½ cards on a phone, so the cut-off one says "swipe". */
const CARD_W = "w-24 shrink-0 snap-start sm:w-36";

/** Where the count sits on the cover: centred on the bottom edge, the same on square and round covers (user pick 2026-11-29). */
const BADGE_PLACEMENT = "tab";

/** Track count as a small badge on the card's cover. As wide as it is tall for one or two digits. */
function CoverCount({ n }: { n: number }) {
  return (
    <Badge size="sm" tone="soft" className="min-w-[1.375rem] justify-center tabular-nums" aria-label={`${n} track${n === 1 ? "" : "s"}`}>
      {n}
    </Badge>
  );
}
