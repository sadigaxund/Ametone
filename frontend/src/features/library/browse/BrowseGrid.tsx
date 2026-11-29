import type { ReactNode } from "react";
import { LayoutGrid, Music, User } from "lucide-react";
import { EmptyState, MediaCard, MediaGrid, Badge } from "my-you-eye";
import type { LibraryItem } from "@/api";
import { BrowseTabs } from "./BrowseTabs";
import { facetsFor, type Facet } from "./facets";
import { useFacetCovers } from "./useFacetCovers";

interface Props {
  items: LibraryItem[];
  field: string;
  onField: (field: string) => void;
  onOpen: (facet: Facet) => void;
  /** Show only the first N cards (the All-tracks band). */
  cap?: number;
  /** Rendered at the end of the header row ("See all" / "Back"). */
  headAction?: (total: number) => ReactNode;
}

/** Tabs + cover-art cards of one grouping (artist cards are circular). */
export function BrowseGrid({ items, field, onField, onOpen, cap, headAction }: Props) {
  const { cover } = useFacetCovers();
  const all = facetsFor(items, field);
  const shown = cap ? all.slice(0, cap) : all;
  const circular = field === "artist";
  return (
    <section aria-label="Browse by" className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-[1_1_16rem]">
          <BrowseTabs items={items} field={field} onField={onField} />
        </div>
        {headAction && <div className="ml-auto shrink-0">{headAction(all.length)}</div>}
      </div>
      <MediaGrid
        empty={
          <EmptyState
            icon={<LayoutGrid aria-hidden />}
            title="Nothing to group yet"
            description="No saved track has a value for this tag."
          />
        }
      >
        {shown.map((f) => (
          <MediaCard
            key={f.value}
            title={f.value}
            coverBadge={<CoverCount n={f.count} />}
            coverBadgePlacement={BADGE_PLACEMENT}
            cover={cover(field, f)}
            shape={circular ? "circle" : "square"}
            fallbackIcon={circular ? <User aria-hidden /> : <Music aria-hidden />}
            onSelect={() => onOpen(f)}
          />
        ))}
      </MediaGrid>
    </section>
  );
}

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
