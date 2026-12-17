import { useQuery } from "@tanstack/react-query";
import { playlistsHolding } from "@/api";
import type { AddToEntry } from "./AddToSheet";

const NONE = new Set<string>();

/** The ids of the playlists that hold a track, asked when Add To opens. */
export function useHolding(track: string | undefined, open: boolean): Set<string> {
  const { data } = useQuery({
    queryKey: ["playlists", "holding", track],
    queryFn: () => playlistsHolding(track!).then((ids) => new Set(ids)),
    enabled: open && !!track,
    staleTime: 0,
  });
  return data ?? NONE;
}

/** A playlist entry says "Already in it" when it holds the track. */
export const marked = (e: AddToEntry, held: Set<string>): AddToEntry => (held.has(e.key) ? { ...e, note: "Already in it" } : e);
