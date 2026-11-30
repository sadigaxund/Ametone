import { useRef, type ReactNode } from "react";
import { ChevronRight, LayoutGrid, Music, User } from "lucide-react";
import { EmptyState, MediaCard, MediaGrid, Badge } from "my-you-eye";
import { EdgeFade } from "@/components/local/EdgeFade";
import { useDragScroll } from "@/util/useDragScroll";
import type { LibraryItem } from "@/api";
import { BrowseTabs } from "./BrowseTabs";
import { facetsFor, type Facet } from "./facets";
import { useFacetCovers } from "./useFacetCovers";

interface Props {
  items: LibraryItem[];
  field: string;
  onField: (field: string) => void;
  onOpen: (facet: Facet) => void;
  /**
   * The All-tracks band: one sideways-scrolling row of the first `limit` cards, ending with a "See all" card
   * when there are more (mock B1). Without it, the full wrapping grid.
   */
  row?: { limit: number; onSeeAll: () => void };
  /** Rendered at the end of the header row ("See all" / "Back"). */
  headAction?: (total: number) => ReactNode;
}

/** Tabs + cover-art cards of one grouping (artist cards are circular). */
export function BrowseGrid({ items, field, onField, onOpen, row, headAction }: Props) {
  const { cover } = useFacetCovers();
  const rowRef = useRef<HTMLDivElement>(null);
  const all = facetsFor(items, field);
  const shown = row ? all.slice(0, row.limit) : all;
  useDragScroll(rowRef, !!row && shown.length > 0); // mouse: drag or wheel scrolls the card row sideways (mock M1)
  const circular = field === "artist";
  const cards = shown.map((f) => (
    <MediaCard
      key={f.value}
      className={row ? CARD_W : undefined}
      title={f.value}
      coverBadge={<CoverCount n={f.count} />}
      coverBadgePlacement={BADGE_PLACEMENT}
      cover={cover(field, f)}
      shape={circular ? "circle" : "square"}
      fallbackIcon={circular ? <User aria-hidden /> : <Music aria-hidden />}
      onSelect={() => onOpen(f)}
    />
  ));
  const empty = (
    <EmptyState
      icon={<LayoutGrid aria-hidden />}
      title="Nothing to group yet"
      description="No saved track has a value for this tag."
    />
  );
  return (
    <section aria-label="Browse By" className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="min-w-0 flex-1">
          <BrowseTabs items={items} field={field} onField={onField} />
        </div>
        {headAction && <div className="ml-auto shrink-0">{headAction(all.length)}</div>}
      </div>
      {!row ? (
        <MediaGrid empty={empty}>{cards}</MediaGrid>
      ) : shown.length === 0 ? (
        empty
      ) : (
        // pb-3: the scrollbar gets its own lane under the titles (an overlay scrollbar would otherwise draw over them).
        <EdgeFade className="-mx-1">
        <div ref={rowRef} className="flex snap-x scroll-px-1 gap-3 overflow-x-auto px-1 pb-3">
          {cards}
          {all.length > shown.length && (
            <MediaCard
              className={CARD_W}
              title={`See all ${all.length}`}
              shape="square"
              fallbackIcon={<ChevronRight aria-hidden />}
              onSelect={row.onSeeAll}
            />
          )}
        </div>
        </EdgeFade>
      )}
    </section>
  );
}

/** Card width in the sideways row: about 3½ cards on a phone, so the cut-off one says "swipe". */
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
