import { useEffect } from "react";
import { Music, SearchX } from "lucide-react";
import { Button, EmptyState, Skeleton } from "my-you-eye";
import { replaceWith, useRoute } from "@/app/router";
import { useLibraryUi, useListUi } from "@/stores/libraryUi";
import { useLibrary, usePlaylists } from "../data";
import { setStartView, useStartView } from "../startView";
import { LibraryToolbar } from "../LibraryToolbar";
import { paths } from "../route";
import { TrackList, TrackListSkeleton } from "../TrackList";
import { useVisible } from "../useVisible";
import { BrowseGrid } from "./BrowseGrid";
import { facetName, facetsFor, itemsForFacet, kindLabel } from "./facets";
import { isKeptGroup, useKeptGroups } from "./keptGroups";
import { FacetHero } from "./FacetHero";
import { useFacetCovers } from "./useFacetCovers";

/** Browse's cover row (opens into the full grid in place); the tracks follow below it in LibraryView. */
export function BrowseBand({ items }: { items: ReturnType<typeof useLibrary>["items"] }) {
  const { go } = useRoute();
  const ui = useListUi();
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
  const { manual } = usePlaylists();
  const { cover } = useFacetCovers();
  const kept = isKeptGroup(useKeptGroups(), field, value);
  const facetItems = itemsForFacet(items, field, value);
  const v = useVisible({ type: "all" }, facetItems);
  const facet = facetsFor(items, field).find((f) => f.value === value);
  const { go } = useRoute();
  // A group this library doesn't have (a start view or link from another library, or its last track was edited away).
  const missing = status === "success" && items.length > 0 && facetItems.length === 0 && !kept;
  useEffect(() => {
    if (missing && useStartView.getState().view === `pin:${field}\u0000${value}`) {
      setStartView("all"); // the Library opened on it: open on Browse from now on, and go there now
      replaceWith(paths.all);
    }
  }, [missing, field, value]);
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
          cover={cover(field, facet ?? { value, coverId: 0, updated: "" })}
          visible={v.visible}
          all={facetItems}
        />
      )}
      <LibraryToolbar items={facetItems} v={v} playlistOrder={false} />
      {status === "pending" ? (
        <TrackListSkeleton />
      ) : facetItems.length === 0 ? (
        <EmptyState icon={<Music aria-hidden />} title="No tracks yet" description={`Give a track the ${kindLabel(field).toLowerCase()} “${value}” and it shows up here.`} />
      ) : (
        <TrackList v={v} libraryCount={facetItems.length} contextLabel={facetName(field, value)} manualPlaylists={manual} />
      )}
    </div>
  );
}

/** `#/library/browse/<field>/<value>`: one group's header and tracks. `#/library/browse[/<field>]` is Browse with that
 *  grid open. */
export function BrowseScreen({ field, value }: { field?: string; value?: string }) {
  const patch = useLibraryUi((s) => s.patch);
  useEffect(() => {
    if (field && value) return;
    patch({ browseOpen: true, ...(field ? { browseField: field } : {}) });
    replaceWith(paths.all);
  }, [field, value, patch]);
  if (field && value) return <FacetView field={field} value={value} />;
  return <TrackListSkeleton />;
}
