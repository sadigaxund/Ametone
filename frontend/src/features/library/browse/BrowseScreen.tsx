import { useEffect } from "react";
import { SearchX } from "lucide-react";
import { Button, EmptyState, Skeleton } from "my-you-eye";
import { useRoute } from "@/app/router";
import { useLibraryUi } from "@/stores/libraryUi";
import { useLibrary, usePlaylists } from "../data";
import { setStartView, useStartView } from "../startView";
import { LibraryToolbar } from "../LibraryToolbar";
import { paths } from "../route";
import { TrackList, TrackListSkeleton } from "../TrackList";
import { useVisible } from "../useVisible";
import { BrowseGrid } from "./BrowseGrid";
import { facetName, facetsFor, itemsForFacet } from "./facets";
import { FacetHero } from "./FacetHero";
import { useFacetCovers } from "./useFacetCovers";

/** Browse's cover row (opens into the full grid in place); the tracks follow below it in LibraryView. */
export function BrowseBand({ items }: { items: ReturnType<typeof useLibrary>["items"] }) {
  const { go } = useRoute();
  const ui = useLibraryUi();
  if (items.length === 0) return null;
  return (
    <BrowseGrid
      items={items}
      field={ui.browseField}
      onField={(browseField) => ui.patch({ browseField })}
      open={ui.browseOpen}
      onOpenChange={(browseOpen) => ui.patch({ browseOpen })}
      onOpen={(f) => go(paths.facet(ui.browseField, f.value))}
    />
  );
}

function FacetView({ field, value }: { field: string; value: string }) {
  const { items, status } = useLibrary();
  const { playlists } = usePlaylists();
  const { has, cover } = useFacetCovers();
  const facetItems = itemsForFacet(items, field, value);
  const v = useVisible({ type: "all" }, facetItems);
  const facet = facetsFor(items, field).find((f) => f.value === value);
  const { go } = useRoute();
  // A group this library doesn't have (a start view or link from another library, or its last track was edited away).
  const missing = status === "success" && items.length > 0 && facetItems.length === 0;
  useEffect(() => {
    if (missing && useStartView.getState().view === `pin:${field}\u0000${value}`) {
      setStartView("all"); // the Library opened on it: open on Browse from now on, and go there now
      go(paths.all);
    }
  }, [missing, field, value, go]);
  if (missing) {
    return (
      <EmptyState icon={<SearchX aria-hidden />} title={`${facetName(field, value)} isn't in this library`} description="Nothing here has it any more."
        action={<Button variant="secondary" onClick={() => go(paths.all)}>Go to Browse</Button>} />
    );
  }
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
          all={facetItems}
        />
      )}
      <LibraryToolbar items={facetItems} v={v} playlistOrder={false} />
      {status === "pending" ? (
        <TrackListSkeleton />
      ) : (
        <TrackList v={v} libraryCount={facetItems.length} contextLabel={facetName(field, value)} manualPlaylists={playlists.filter((p) => p.kind !== "dynamic")} />
      )}
    </div>
  );
}

/**
 * `#/library/browse/<field>/<value>`: one group's header + track list. The old full-grid routes
 * (`#/library/browse[/<field>]`) land on Browse with that grid open.
 */
export function BrowseScreen({ field, value }: { field?: string; value?: string }) {
  const { go } = useRoute();
  const patch = useLibraryUi((s) => s.patch);
  useEffect(() => {
    if (field && value) return;
    patch({ browseOpen: true, ...(field ? { browseField: field } : {}) });
    go(paths.all);
  }, [field, value, patch, go]);
  if (field && value) return <FacetView field={field} value={value} />;
  return <TrackListSkeleton />;
}
