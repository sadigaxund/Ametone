// Play-while-rendering orchestration (R6). A mix that is not rendered yet is started
// server-side (`/stream/prepare`), polled (`/stream/status`, which also keeps the render
// alive: an unwatched render is cancelled after ~20 s), and then either
//  - streamed straight away ("stream" mode: nothing audible yet, start near 0), or
//  - waited for ("wait" mode: another mix keeps playing / the start is far in): once the
//    render is done the normal gapless A/B handoff runs at the live playhead.
// When a streamed render finishes, the element is reloaded onto the final Range-seekable
// file at the playhead (or at a seek that was requested beyond the rendered part).
import { previewPrepare, previewStatus, type RenderStatus } from "@/api";
import { toastError } from "@/app/toast";
import { usePreview } from "@/stores/previewStore";
import { formatTime } from "../format";
import type { PreviewEngine } from "./engine";

const POLL_MS = 600;
/** Starts at or before this position can be streamed; later ones wait for the full render. */
const STREAM_START_MAX = 2;

let token = 0;
let mode: "stream" | "wait" | null = null;

const patch = usePreview.getState().patch;

export const renderBusy = () => usePreview.getState().rendering;
export const renderMode = () => mode;

function clear() {
  mode = null;
  patch({ rendering: false, renderLabel: "", renderedSeconds: 0, pendingSeek: null });
}

/** Abandon any pending render wait (stop, new source, pause while only waiting). */
export function cancelRender() {
  token++;
  if (usePreview.getState().rendering) clear();
}

export function labelFor(s: RenderStatus, pendingSeek: number | null): string {
  if (s.status === "preparing") {
    const c = s.cache_percent ?? 0;
    return c > 0 && c < 100 ? `Downloading audio ${Math.floor(c)}%` : "Preparing audio…";
  }
  const base = `Rendering preview ${Math.floor(s.percent)}%`;
  return pendingSeek != null ? `${base} · jumping to ${formatTime(pendingSeek)} when ready` : base;
}

/** Record a seek that is beyond what has been rendered; replayed after the upgrade. */
export function blockSeek(t: number) {
  if (usePreview.getState().rendering) patch({ pendingSeek: t });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Play `url` at `pos`; renders it first (streaming or waiting) when it is not cached yet. */
export async function playMix(eng: PreviewEngine, url: string, pos: number) {
  if (url === eng.currentSrc && eng.active.src) {
    eng.playPreview(url, pos); // already loaded (rendered, or the stream we are watching)
    return;
  }
  const my = ++token;
  const stale = () => my !== token;
  const fail = (msg: string) => {
    if (stale()) return;
    if (mode === "stream") eng.stopPlayback();
    clear();
    patch({ loading: false });
    eng.forgetSource();
    toastError(msg || "Preview render failed.");
  };
  patch({ rendering: true, renderLabel: "Preparing audio…", renderedSeconds: 0, pendingSeek: null });
  let st: RenderStatus;
  try {
    st = await previewPrepare(url);
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
    return;
  }
  if (stale()) return;
  if (st.status === "done") {
    clear();
    eng.playPreview(url, pos);
    return;
  }
  if (st.status === "error" || st.status === "cancelled") return fail(st.message ?? "");

  mode = eng.paused && pos <= STREAM_START_MAX ? "stream" : "wait";
  patch({ loading: true });
  if (mode === "stream") eng.playPreview(url, pos, { partial: true });

  while (!stale()) {
    patch({ renderLabel: labelFor(st, usePreview.getState().pendingSeek),
            renderedSeconds: mode === "stream" && st.streamable ? st.rendered_seconds : 0 });
    if (st.status === "done") break;
    if (st.status === "error" || st.status === "cancelled") return fail(st.message ?? "");
    await sleep(POLL_MS);
    if (stale()) return;
    try {
      st = await previewStatus(url);
    } catch {
      /* transient: keep polling */
    }
  }
  if (stale()) return;
  const seek = usePreview.getState().pendingSeek;
  const was = mode;
  clear();
  if (was === "stream") {
    eng.upgradeStream(url, seek);
  } else {
    patch({ loading: false });
    eng.playPreview(url, eng.paused ? pos : eng.currentTime);
  }
}
