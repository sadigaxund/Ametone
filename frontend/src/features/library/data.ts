import { ApiError } from "@/api/client";
import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getPlaylist, listLibrary, listPlaylists, type LibraryItem, type PlaylistDetail, type PlaylistSummary } from "@/api";
import { syncLibrary } from "@/features/player";
import { queryClient } from "@/app/queryClient";

export const libraryKey = ["library"] as const;
export const playlistsKey = ["playlists"] as const;
export const playlistKey = (id: string) => ["playlists", id] as const;

/** The one `GET /library` payload; unresolved stubs stay out of the resolved list (legacy `loadLibrary`). */
export function useLibrary() {
  // Each load asks only for what changed since the list held here (docs/plan.md 36), so loading on every mount is cheap.
  const query = useQuery({
    queryKey: libraryKey,
    queryFn: () => listLibrary(queryClient.getQueryData<Awaited<ReturnType<typeof listLibrary>>>(libraryKey)),
    refetchOnMount: "always",
  });
  const all = query.data?.items;
  // Keep the player's copies (favorite, stats, updated_at) and queue in step after every fetch.
  useEffect(() => {
    if (all) syncLibrary(all);
  }, [all]);
  const split = useMemo(() => {
    const items: LibraryItem[] = [];
    const unresolved: LibraryItem[] = [];
    for (const it of all ?? []) (it.unresolved ? unresolved : items).push(it);
    return { items, unresolved };
  }, [all]);
  return { ...split, status: query.status, error: query.error, refetch: query.refetch };
}

const NONE: PlaylistSummary[] = [];
export function usePlaylists() {
  const query = useQuery({ queryKey: playlistsKey, queryFn: listPlaylists, refetchOnMount: "always" });
  const playlists = query.data?.items ?? NONE;
  // The ones tracks can be added to. One list for as long as nothing changes: rows compare it (TrackRow's memo).
  const manual = useMemo(() => playlists.filter((p) => p.kind !== "dynamic"), [playlists]);
  return { playlists, manual, status: query.status };
}

export function usePlaylistDetail(id: string | null) {
  return useQuery<PlaylistDetail>({
    queryKey: playlistKey(id ?? ""),
    queryFn: () => getPlaylist(id ?? ""),
    enabled: id !== null,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 3, // gone is gone: no retries
  });
}
