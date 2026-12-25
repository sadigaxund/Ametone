// The library's tracks by id, for what other devices play and send.
import { listLibrary, type LibraryItem } from "@/api";
import { queryClient } from "@/app/queryClient";
import { trackKey } from "@/util/trackKey";

export function libraryItems(): LibraryItem[] {
  return queryClient.getQueryData<{ items: LibraryItem[] }>(["library"])?.items ?? [];
}

export const keyOf = (t: LibraryItem | null) => t && trackKey(t);

/** Tracks by id; the library is asked again when `wanted` is one this page has not seen yet. */
export async function findTracks(ids: string[], wanted?: string): Promise<LibraryItem[]> {
  if (wanted && !libraryItems().some((t) => keyOf(t) === wanted)) {
    await queryClient.fetchQuery({ queryKey: ["library"], queryFn: () => listLibrary(queryClient.getQueryData(["library"])), staleTime: 0 }).catch(() => {});
  }
  const byKey = new Map(libraryItems().map((t) => [keyOf(t), t]));
  return ids.flatMap((k) => byKey.get(k) ?? []);
}
export const findTrack = async (id: string) => (await findTracks([id], id))[0];
