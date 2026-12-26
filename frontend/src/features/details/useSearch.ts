import { useCallback, useEffect, useRef, useState } from "react";
import { detailsStatus, startDetails, stopDetails, type CoverSize, type DetailsFound, type SongAsked } from "@/api";
import { toastFail } from "@/app/toastFail";

export interface Search {
  /** blank: no title to search with. */
  phase: "blank" | "busy" | "done";
  /** How many of the three sources have answered. */
  done: number;
  found: DetailsFound | null;
  /** The size of the library track's own picture, as the server sees it. */
  mineCover?: CoverSize;
}

const ASK_MS = 500;

/** One song looked up; a new search drops the one before. `had`: answers that are there already. */
export function useSearch(song: SongAsked, had?: DetailsFound) {
  const [state, set] = useState<Search>(() => ({ phase: had ? "done" : song.title.trim() ? "busy" : "blank", done: had ? 3 : 0, found: had ?? null }));
  const seq = useRef(0);
  const job = useRef("");
  const drop = () => {
    if (job.current) void stopDetails(job.current).catch(() => {});
    job.current = "";
  };
  const stop = () => { seq.current++; drop(); };
  const run = useCallback(async (more: Partial<SongAsked> = {}) => {
    const me = ++seq.current;
    drop();
    set((s) => ({ ...s, phase: "busy", done: 0, found: null }));
    try {
      const { id } = await startDetails({ ...song, ...more });
      if (me !== seq.current) return void stopDetails(id).catch(() => {});
      job.current = id;
      for (;;) {
        await new Promise((r) => setTimeout(r, ASK_MS));
        if (me !== seq.current) return;
        const st = await detailsStatus(id);
        if (me !== seq.current) return;
        set({ phase: st.result ? "done" : "busy", done: st.done, found: st.result, mineCover: st.mine_cover });
        if (st.result) return;
      }
    } catch (e) {
      if (me !== seq.current) return;
      set((s) => ({ ...s, phase: "done", found: { state: "none", why: "No source answered", match: null, matches: [], answers: {}, failed: [] } }));
      toastFail("Could not search", "Search Details failed", e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const t = !had && song.title.trim() ? setTimeout(() => void run()) : undefined;
    return () => { clearTimeout(t); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { ...state, run };
}
