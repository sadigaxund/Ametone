import { getCacheStatus } from "@/api";
import { toastFail } from "@/app/toastFail";
import { useSource } from "@/stores/downloadSource";
import { usePipeline } from "@/stores/pipelineStore";

const POLL_MS = 600;
let timer: ReturnType<typeof setInterval> | null = null;
let generation = 0;

export function stopCachePoll() {
  generation++; // late responses of the old poll are ignored
  if (timer) clearInterval(timer);
  timer = null;
}

/** Poll `/cache-status` every 600 ms; the first half of the bar is the cache phase. */
export function startCachePoll(url: string) {
  stopCachePoll();
  const mine = generation;
  const pl = usePipeline.getState();
  useSource.getState().patch({ isCached: false });
  pl.show();
  pl.patch({ cache: "active" });
  pl.progress(2, "Downloading…");

  timer = setInterval(() => {
    getCacheStatus(url)
      .then((data) => {
        if (mine !== generation) return;
        const p = usePipeline.getState();
        if (data.status === "error") {
          // Plan T5: stop polling and surface the failure (the old UI polled forever at ~2%).
          stopCachePoll();
          p.hide();
          toastFail("Could not get this track from its source", "Caching failed", data.message);
          return;
        }
        if (!data.cached) {
          p.progress((data.progress || 0) * 0.5, `Downloading ${Math.round(data.progress || 0)}%`);
          return;
        }
        useSource.getState().patch({ isCached: true });
        stopCachePoll();
        p.patch({ cache: "done", connectorDone: true });
        p.progress(50, ""); // ready: the bar shows nothing (the progress line already says it)
      })
      .catch(() => {
        /* silently retry */
      });
  }, POLL_MS);
}
