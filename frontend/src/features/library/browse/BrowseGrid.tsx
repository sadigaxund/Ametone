import type { ReactNode } from "react";
import { LayoutGrid, Music, User } from "lucide-react";
import { EmptyState } from "my-you-eye";
import type { LibraryItem } from "@/api";
import { MediaCard, MediaGrid } from "@/components/local";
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
        <h2 className="m-0 font-display text-base font-bold">Browse by</h2>
        <div className="min-w-0 flex-[1_1_16rem]">
          <BrowseTabs items={items} field={field} onField={onField} />
        </div>
        {headAction?.(all.length)}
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
            subtitle={`${f.count} track${f.count === 1 ? "" : "s"}`}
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
