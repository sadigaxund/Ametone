import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { coverUrl, facetCoverUrl, getFacets, type FacetCovers } from "@/api";
import { useLibraryUi } from "@/stores/libraryUi";
import { yearCover } from "./yearCover";
import { isNone, type Facet } from "./facets";

export const facetsKey = ["facets"] as const;

/** `GET /facets` (which groups have a custom cover); refetched on every entry to the library. */
export function useFacetCovers() {
  const query = useQuery<FacetCovers>({ queryKey: facetsKey, queryFn: getFacets, refetchOnMount: "always" });
  const ver = useLibraryUi((s) => s.facetVer);
  const sets = useMemo(
    () => new Map(Object.entries(query.data ?? {}).map(([f, vals]) => [f, new Set(vals)])),
    [query.data],
  );
  const has = useCallback((field: string, value: string) => sets.get(field)?.has(value) === true, [sets]);
  /** Custom cover when one is listed, else a drawn year for Years, else the cover of the group's first track. None for the
   *  tracks without a value: their icon shows. */
  const cover = useCallback(
    (field: string, f: Pick<Facet, "value" | "coverId" | "updated">) =>
      isNone(f.value) ? "" : has(field, f.value) ? facetCoverUrl(field, f.value, ver, 300) : (field === "year" && yearCover(f.value)) || coverUrl(f.coverId, f.updated, 300),
    [has, ver],
  );
  return { has, cover };
}
