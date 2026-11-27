import { useEffect } from "react";
import { previewStatus } from "@/api";
import { useMixer } from "@/stores/mixerStore";
import { useMixStatus } from "@/stores/mixStatus";
import { previewUrlFrom } from "../preview/fx";

const TICK_MS = 500;
const AUDIBLE_MS = 1000;
const BACKGROUND_MS = 2500;

/**
 * Keeps every mix row's render state fresh: the audible (selected) mix is polled every 1 s and tells the scheduler
 * it is audible; the others every 2.5 s without the flag; mixes that finished (or failed) are never polled again.
 */
export function useMixStatusPolling() {
  useEffect(() => {
    const last = new Map<number, number>();
    const inflight = new Set<number>();
    const tick = () => {
      const { snapshots, activeId } = useMixer.getState();
      const known = useMixStatus.getState();
      known.prune(snapshots.map((s) => s.id));
      const now = Date.now();
      for (const s of snapshots) {
        const st = known.byId[s.id]?.status;
        if (st === "done" || st === "error" || st === "cancelled" || inflight.has(s.id)) continue;
        const audible = s.id === activeId;
        if (now - (last.get(s.id) ?? 0) < (audible ? AUDIBLE_MS : BACKGROUND_MS)) continue;
        last.set(s.id, now);
        inflight.add(s.id);
        previewStatus(previewUrlFrom(s.params), { audible })
          .then((r) => useMixStatus.getState().set(s.id, { status: r.status, percent: r.percent }))
          .catch(() => {})
          .finally(() => inflight.delete(s.id));
      }
    };
    tick();
    const t = setInterval(tick, TICK_MS);
    return () => clearInterval(t);
  }, []);
}
