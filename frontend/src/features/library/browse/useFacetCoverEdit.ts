import { deleteFacetCover, putFacetCover } from "@/api";
import { queryClient } from "@/app/queryClient";
import { toastError } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { useLibraryUi } from "@/stores/libraryUi";
import { resizeImageFile } from "@/util/image";
import { facetsKey } from "./useFacetCovers";

const COVER_MAX = 600;

/** Upload / remove the custom image of one facet (`PUT` / `DELETE /facets/{field}/{value}/cover`). */
export function useFacetCoverEdit(field: string, value: string) {
  const done = async () => {
    useLibraryUi.getState().patch({ facetVer: Date.now() });
    await queryClient.invalidateQueries({ queryKey: facetsKey });
  };
  return {
    async upload(file: File | undefined) {
      if (!file) return;
      try {
        const { base64 } = await resizeImageFile(file, COVER_MAX);
        await putFacetCover(field, value, base64);
        await done();
      } catch (e) {
        toastFail("Could not save the picture", "Facet cover failed", e);
      }
    },
    async remove() {
      try {
        await deleteFacetCover(field, value);
        await done();
      } catch {
        toastError("Could not remove the picture");
      }
    },
  };
}
