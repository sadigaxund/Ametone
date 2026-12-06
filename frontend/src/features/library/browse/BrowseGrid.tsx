import { useEffect, useRef, useState, type RefObject } from "react";
import { ChevronDown, ChevronUp, LayoutGrid, Music, User } from "lucide-react";
import { Button, EmptyState, Badge, ScrollArea, Tooltip } from "my-you-eye";
import { useDragScroll } from "@/util/useDragScroll";
import { useFlip } from "@/util/useFlip";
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
  const capture = useFlip(rowRef, open);
  const fit = useColumns(rowRef, shown.length > 0);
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
      <Button variant="ghost" size="sm" aria-expanded={open} aria-label={open ? "Show as a row" : "Show as a grid"} onClick={() => {
          capture();
          onOpenChange(!open);
        }}>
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
      ) : (
        // One container for the row and the grid (owner, 2026-12-06): only its layout changes, so the cards stay (no
        // cover blinks) and glide to their places (useFlip). The grid keeps the row's card size in fixed tracks; spread
        // to both edges only when it has more cards than one row holds, so cards that all fit sit where the row has them.
        // pb-3 in both: the row's scrollbar lane, so the height is the same too. The fade marks an edge with more cards.
        <ScrollArea
          ref={rowRef} data-browse-cards orientation="horizontal" fade
          className={`-mx-1 scroll-px-1 gap-x-3 px-1 pb-3 ${open ? `grid grid-cols-[repeat(auto-fill,6rem)] sm:grid-cols-[repeat(auto-fill,9rem)] ${shown.length > fit ? "justify-between" : "justify-start"}` : "flex snap-x"}`}
        >
          {cards}
        </ScrollArea>
      )}
    </section>
  );
}

/** How many cards one line of the container holds (for the grid's spread). */
function useColumns(ref: RefObject<HTMLDivElement | null>, any: boolean) {
  const [n, setN] = useState(Infinity);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const card = el.querySelector<HTMLElement>("[data-flip]");
      if (!card) return;
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const inner = el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft) - parseFloat(getComputedStyle(el).paddingRight);
      setN(Math.max(1, Math.floor((inner + gap) / (card.offsetWidth + gap))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, any]);
  return n;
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
