// The header breadcrumb's shared steps (ListHeader `crumbs`): where each list lives in the Library.
import { useRoute } from "@/app/router";
import { useLibraryUi } from "@/stores/libraryUi";
import type { Crumb } from "./ListHeader";
import { BROWSE_FIELDS } from "./browse/facets";
import { paths } from "./route";

/** "Library" (All Tracks), "Browse" (the grid opened) and one Browse field ("Artists"), as links. */
export function useCrumbs() {
  const { go } = useRoute();
  const patch = useLibraryUi((s) => s.patch);
  const library: Crumb = { label: "Library", onClick: () => go(paths.all) };
  const browse: Crumb = { label: "Browse", onClick: () => { patch({ browseOpen: true }); go(paths.all); } };
  const field = (f: string): Crumb => ({
    label: BROWSE_FIELDS.find((x) => x.field === f)?.label ?? f,
    onClick: () => { patch({ browseField: f, browseOpen: true }); go(paths.all); },
  });
  return { library, browse, field };
}
