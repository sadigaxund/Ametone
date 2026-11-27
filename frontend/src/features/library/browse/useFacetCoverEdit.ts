import { deleteFacetCover, putFacetCover } from "@/api";
import { queryClient } from "@/app/queryClient";
import { toastError } from "@/app/toast";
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
        toastError(e instanceof Error && e.message === "Could not read that image" ? e.message : `Upload failed: ${e instanceof Error ? e.message : ""}`);
      }
    },
    async remove() {
      try {
        await deleteFacetCover(field, value);
        await done();
      } catch {
        toastError("Remove failed");
      }
    },
  };
}
