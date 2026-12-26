import { deleteFacetCover, putFacetCover } from "@/api";
import { queryClient } from "@/app/queryClient";
import { toastFail } from "@/app/toastFail";
import { useLibraryUi } from "@/stores/libraryUi";
import { facetsKey } from "./useFacetCovers";

/** Set or remove a group's own picture; true when it is done. */
export function useFacetCoverEdit(field: string) {
  const run = async (what: () => Promise<unknown>, failed: string) => {
    try {
      await what();
      useLibraryUi.getState().patch({ facetVer: Date.now() });
      await queryClient.invalidateQueries({ queryKey: facetsKey, exact: true });
      return true;
    } catch (e) {
      // toast-passthrough: `failed` is a fixed sentence given by the caller
      toastFail(failed, "Facet cover failed", e);
      return false;
    }
  };
  return {
    put: (value: string, base64: string) => run(() => putFacetCover(field, value, base64), "Could not save the picture"),
    remove: (value: string) => run(() => deleteFacetCover(field, value), "Could not remove the picture"),
  };
}
