// What happens when the server, or its music folder, is back: the lists load again and refused changes are named.
import { useEffect } from "react";
import { SERVER_BACK_EVENT, SERVER_FRESH_EVENT, takeFresh, takeWhole } from "@/api/away";
import { useConfig } from "./configStore";
import { queryClient } from "./queryClient";
import { toastError } from "./toast";

/** After changes went out late the library is asked for whole once: as changes since the last list, the server would
 *  leave out a track where its own value stayed, and this page would keep showing the other. */
function dropRev() {
  if (takeWhole()) queryClient.setQueryData<{ rev?: string }>(["library"], (d) => d && { ...d, rev: undefined });
}

export function useServerBack() {
  useEffect(() => {
    const back = (e: Event) => {
      dropRev();
      void useConfig.getState().load(); // it may be a newer version now
      // full-refetch: the server is back after being away: the changes that waited went to it and its own lists replace the remembered ones.
      void queryClient.invalidateQueries();
      const refused = (e as CustomEvent<number>).detail;
      if (refused) toastError(`The server did not accept ${refused} change${refused === 1 ? "" : "s"} made earlier`);
    };
    // Opened from memory and the server answered: its config and lists again, in place.
    const fresh = () => {
      if (!takeFresh()) return; // already reloaded for this answer
      dropRev();
      void useConfig.getState().load();
      // A list still loading from memory is not loaded again by the invalidation below (react-query joins the running load),
      // so each is loaded again once it is in.
      const cache = queryClient.getQueryCache();
      const loading = new Set(cache.findAll({ fetchStatus: "fetching" }).map((q) => q.queryHash));
      if (loading.size) {
        const stop = cache.subscribe((e) => {
          if (e.type !== "updated" || (e.action.type !== "success" && e.action.type !== "error") || !loading.delete(e.query.queryHash)) return;
          void queryClient.invalidateQueries({ queryKey: e.query.queryKey, exact: true });
          if (!loading.size) stop();
        });
      }
      // full-refetch: the lists shown came from this device's memory; the server's own answer replaces them once (the
      // library list as changes since the remembered one).
      void queryClient.invalidateQueries();
    };
    window.addEventListener(SERVER_BACK_EVENT, back);
    window.addEventListener(SERVER_FRESH_EVENT, fresh);
    fresh(); // the server may have answered before this mounted
    return () => {
      window.removeEventListener(SERVER_BACK_EVENT, back);
      window.removeEventListener(SERVER_FRESH_EVENT, fresh);
    };
  }, []);
}

/** While the music folder is away the page asks every 15 seconds (it also hears: features/player/shared.ts). */
export function useFolderWatch(away: boolean) {
  useEffect(() => {
    if (!away) return;
    const t = setInterval(() => void useConfig.getState().load(), 15_000);
    return () => {
      clearInterval(t);
      // full-refetch: the music folder is back: lists that could not be read until now.
      void queryClient.invalidateQueries();
    };
  }, [away]);
}
