import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { sharesKey, type LibraryItem, type PlaylistSummary } from "@/api";
import { useShareLinks } from "./links";

/** A change to your playlists, Favorites or tags shows in the Shared lists that keep up to date: the server works them
 *  out, so the (short) list of Shared lists is asked for again once the change is in. */
export function useFollowSources(items: LibraryItem[], playlists: PlaylistSummary[]) {
  const qc = useQueryClient();
  const any = useShareLinks().some((s) => s.follow);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!any) return;
    const t = setTimeout(() => void qc.invalidateQueries({ queryKey: sharesKey }), 600);
    return () => clearTimeout(t);
    // Only the sources: a list that keeps up to date being switched on already brings its own answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, playlists]);
}
