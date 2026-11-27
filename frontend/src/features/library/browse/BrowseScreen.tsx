import { useEffect } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Button, Skeleton } from "my-you-eye";
import { useRoute } from "@/app/router";
import { useLibraryUi } from "@/stores/libraryUi";
import { useLibrary, usePlaylists } from "../data";
import { LibraryToolbar } from "../LibraryToolbar";
import { paths } from "../route";
import { TrackList, TrackListSkeleton } from "../TrackList";
import { useVisible } from "../useVisible";
import { BrowseGrid } from "./BrowseGrid";
import { facetsFor, itemsForFacet } from "./facets";
import { FacetHero } from "./FacetHero";
import { useFacetCovers } from "./useFacetCovers";

/** Capped band under the title on All tracks; "See all" opens the full grid (`#/library/browse`). */
export function BrowseBand({ items }: { items: ReturnType<typeof useLibrary>["items"] }) {
  const { go } = useRoute();
  const ui = useLibraryUi();
  if (items.length === 0) return null;
  return (
    <BrowseGrid
      items={items}
      field={ui.browseField}
      onField={(browseField) => ui.patch({ browseField })}
      cap={4}
      onOpen={(f) => {
        ui.patch({ browseFrom: "all" });
        go(paths.facet(ui.browseField, f.value));
      }}
      headAction={(total) =>
        total > 4 ? (
          <Button variant="ghost" size="sm" onClick={() => go(paths.browseField(ui.browseField))}>
            See all {total} <ChevronRight aria-hidden />
          </Button>
        ) : null
      }
    />
  );
}

function FacetView({ field, value }: { field: string; value: string }) {
  const { go } = useRoute();
  const { items, status } = useLibrary();
  const { playlists } = usePlaylists();
  const from = useLibraryUi((s) => s.browseFrom);
  const { has, cover } = useFacetCovers();
  const facetItems = itemsForFacet(items, field, value);
  const v = useVisible({ type: "all" }, facetItems);
  const facet = facetsFor(items, field).find((f) => f.value === value);
  const back = () => go(from === "all" ? paths.all : paths.browseField(field));
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {status === "pending" ? (
        <Skeleton shape="rect" className="h-44 w-full" />
      ) : (
        <FacetHero
          field={field}
          value={value}
          cover={facet ? cover(field, facet) : ""}
          hasCustomCover={has(field, value)}
          visible={v.visible}
          onBack={back}
        />
      )}
      <LibraryToolbar items={facetItems} v={v} manualPlaylist={false} />
      {status === "pending" ? (
        <TrackListSkeleton />
      ) : (
        <TrackList v={v} libraryCount={facetItems.length} contextLabel={value} manualPlaylists={playlists.filter((p) => p.kind !== "dynamic")} />
      )}
    </div>
  );
}

/** `#/library/browse[/<field>[/<value>]]`: the full grid, or one group's hero + track list. */
export function BrowseScreen({ field, value }: { field?: string; value?: string }) {
  const { go } = useRoute();
  const ui = useLibraryUi();
  const { items, status } = useLibrary();
  const active = field ?? ui.browseField;
  useEffect(() => {
    if (field && field !== ui.browseField) ui.patch({ browseField: field });
  }, [field, ui]);

  if (field && value) return <FacetView field={field} value={value} />;
  if (status === "pending") return <TrackListSkeleton />;
  return (
    <BrowseGrid
      items={items}
      field={active}
      onField={(f) => {
        ui.patch({ browseField: f });
        go(paths.browseField(f));
      }}
      onOpen={(f) => {
        ui.patch({ browseFrom: "grid" });
        go(paths.facet(active, f.value));
      }}
      headAction={() => (
        <Button variant="ghost" size="sm" onClick={() => go(paths.all)}>
          <ArrowLeft aria-hidden /> Back
        </Button>
      )}
    />
  );
}
