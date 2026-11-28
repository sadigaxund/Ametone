// Play-while-rendering orchestration (R6). A mix that is not rendered yet is started
// server-side (`/stream/prepare`, flagged `audible` so the scheduler runs it first), polled
// (`/stream/status`; renders run to completion on the server, polling only reads), and then either
//  - streamed straight away ("stream" mode: nothing audible yet, start near 0), or
//  - waited for ("wait" mode: another mix keeps playing / the start is far in): once the
//    render is done the normal gapless A/B handoff runs at the live playhead.
// When a streamed render finishes, the element is reloaded onto the final Range-seekable
// file at the playhead (or at a seek that was requested beyond the rendered part).
//  - "tail" mode (R15): a mix switched to WHILE playing is also rendered from just ahead of the
//    playhead (tail.ts); once that is audible the full render is only waited for to hand over
//    tail -> full at the playhead (handover.ts). While "wait" is the mode (tail pending, or both tail
//    tries failed) the old mix keeps playing and the full render is waited for as before.
import { previewPrepare, previewStatus, type RenderStatus } from "@/api";
import { toastError } from "@/app/toast";
import { usePreview } from "@/stores/previewStore";
import type { PreviewEngine } from "./engine";
import { GECKO } from "./audioHelpers";
import { upgradeTail } from "./handover";
import { dropTail, tailSwitch, tailUrl, type TailRun } from "./tail";

const POLL_MS = 600;
/** Starts at or before this position can be streamed; later ones wait for the full render. */
const STREAM_START_MAX = 2;

let token = 0;
let mode: "stream" | "wait" | "tail" | null = null;
let target = "";
/** The tail being played (mode "tail"), or the one a seek is loading. */
let tail: TailRun | null = null;
let seekingTo: number | null = null;

const patch = usePreview.getState().patch;

export const renderBusy = () => usePreview.getState().rendering;
export const renderMode = () => mode;
/** The mix URL the current render wait is for ("" when none). */
export const renderTarget = () => (usePreview.getState().rendering ? target : "");

function clear() {
  mode = null;
  tail = null;
  seekingTo = null;
  patch({ rendering: false, renderedSeconds: 0, pendingSeek: null });
}

/** Abandon any pending render wait (stop, new source, pause while only waiting). */
export function cancelRender() {
  token++;
  if (usePreview.getState().rendering) clear();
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
  target = url;
  const stale = () => my !== token;
  const fail = (msg: string) => {
    if (stale()) return;
    if (mode === "stream") eng.stopPlayback();
    clear();
    patch({ loading: false });
    eng.forgetSource();
    toastError(msg || "Preview render failed.");
  };
  patch({ rendering: true, renderedSeconds: 0, pendingSeek: null });
  let st: RenderStatus;
  try {
    st = await previewPrepare(url, true);
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
    return;
  }
  if (stale()) return;
  if (st.status === "done") {
    clear();
    await switchTo(eng, url, pos, stale);
    return;
  }
  if (st.status === "error" || st.status === "cancelled") return fail(st.message ?? "");

  mode = eng.paused && pos <= STREAM_START_MAX ? "stream" : "wait";
  patch({ loading: true });
  if (mode === "stream") eng.playPreview(url, pos, { partial: true });
  // Switching mid-play: also render the new mix from just ahead of the playhead and hand over to it (R15).
  let tailPending = false;
  if (mode === "wait" && !eng.paused && eng.currentSrc) {
    tailPending = true;
    void tailSwitch(eng, url, stale).then((t) => {
      tailPending = false;
      if (!t || stale()) return;
      tail = t;
      mode = "tail";
      patch({ loading: false, rendering: true });
    });
  }

  while (!stale()) {
    let shown = mode === "stream" && st.streamable ? st.rendered_seconds : 0;
    if (renderMode() === "tail" && tail) shown = await tailExtent(tail, shown);
    patch({ renderedSeconds: shown });
    if (st.status === "done") break;
    if (st.status === "error" || st.status === "cancelled") return fail(st.message ?? "");
    await sleep(POLL_MS);
    if (stale()) return;
    try {
      st = await previewStatus(url, { audible: true });
    } catch {
      /* transient: keep polling */
    }
  }
  if (stale()) return;
  const seek = usePreview.getState().pendingSeek;
  const was = renderMode();
  if (was === "tail") {
    // tail -> full at the playhead, gapless; the tail keeps playing until the aligned swap.
    const ok = await upgradeTail(eng, url, stale);
    if (stale()) return;
    clear();
    patch({ loading: false });
    if (!ok) eng.playPreview(url, eng.paused ? eng.currentTime : eng.currentTime + 0.05, { reload: true });
    return;
  }
  clear();
  if (tailPending) {
    token++; // the tail was still being prepared: drop it, the full file is here
    await sleep(30); // let its handover loop see that and release the standby element
  }
  if (was === "stream") {
    eng.upgradeStream(url, seek);
  } else {
    patch({ loading: false });
    await switchTo(eng, url, pos, stale);
  }
}

/**
 * Switch to a rendered mix. While another one plays (not on Gecko: its clock is too coarse to steer), the new one
 * starts muted ahead of the playhead and only takes over once both clocks agree (handover.ts), so no time slips.
 * The plain handoff below swapped as soon as the new element ran, which skipped ahead by tens of ms.
 */
async function switchTo(eng: PreviewEngine, url: string, pos: number, stale: () => boolean) {
  if (!eng.paused && eng.currentSrc && !GECKO) {
    const tok = eng.beginSwitch(); // supersede any handoff still in flight
    const gone = () => stale() || eng.isStale(tok);
    if ((await upgradeTail(eng, url, gone)) || gone()) return;
  }
  eng.playPreview(url, eng.paused ? pos : eng.currentTime);
}

/** Rendered extent shown while a tail plays: where the tail started plus what the server has written of it. */
async function tailExtent(t: TailRun, last: number): Promise<number> {
  try {
    const s = await previewStatus(t.url, { audible: true });
    if (s.status === "done") return usePreview.getState().duration;
    return t.from + s.rendered_seconds;
  } catch {
    return last;
  }
}

/**
 * A seek while a tail plays that the tail does not hold: render a new tail at `t` and switch to it (a short load,
 * user-initiated; the old tail keeps playing meanwhile). False when no tail is playing, so the caller blocks the seek.
 */
export function seekTail(eng: PreviewEngine, t: number): boolean {
  if (mode !== "tail" || !tail) return false;
  if (seekingTo != null && Math.abs(seekingTo - t) < 0.5) return true;
  seekingTo = t;
  const from = Math.max(0.05, t); // a tail must start after 0: origin 0 means "a whole file" to the engine
  const turl = tailUrl(target, from);
  const my = token;
  void previewPrepare(turl, true)
    .then(() => {
      if (my !== token) return dropTail(turl);
      tail = { url: turl, from };
      eng.playPreview(target, from, { partial: true, exact: true, origin: from, src: turl, reload: true });
    })
    .catch(() => {
      seekingTo = null;
    });
  return true;
}
