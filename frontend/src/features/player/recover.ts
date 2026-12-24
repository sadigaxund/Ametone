// A streamed track whose connection breaks shows as loading and is loaded again at its place by the shared schedule
// (app/retry.ts), past the stored copy in sw.js (`net=1`). After the last missed try, or a clear no, it has failed.
import { rebase, withParam } from "@/api/server";
import { GIVE_UP_AFTER, retrying } from "@/app/retry";
import { usePlayer } from "@/stores/playerStore";
import { getAudio, holdPlace, loadAgain, loadNumber, onAudio } from "./engine";

const STALL_MS = 10_000;
const ANSWER_MS = 4000;
let stallTimer: ReturnType<typeof setTimeout> | undefined;
let load = -1; // the load being saved
let broken = 0; // it was all there and still would not play
let giveUp = () => {};
const retry = retrying(() => void again());

/** The track failed or got stuck: try it again. `failed` runs when it is given up. */
export function recover(why: string, failed: () => void) {
  const el = getAudio();
  const err = el.error ? ` (media error ${el.error.code}${el.error.message ? `: ${el.error.message}` : ""})` : "";
  console.error(`Ametone player: ${why}${err} at ${el.currentTime.toFixed(1)} s of ${el.getAttribute("src") ?? ""}`);
  giveUp = failed;
  if (load !== loadNumber()) {
    load = loadNumber();
    broken = 0;
    retry.ok();
  }
  miss();
}

function miss() {
  if (retry.waiting) return;
  holdPlace();
  if (retry.miss() >= GIVE_UP_AFTER) return end();
  usePlayer.getState().patch({ loading: true });
}

function end() {
  retry.ok();
  load = -1;
  giveUp();
}

async function again() {
  const el = getAudio(), mine = load;
  if (mine !== loadNumber()) return;
  const url = rebase(el.dataset.server ?? "");
  if (!url || broken > 1) return end();
  // A file on this phone: the same address once more, without a query, which would become part of its name.
  if (url.includes("/_capacitor_") || url.startsWith("blob:")) {
    broken = 2;
    return loadAgain(url);
  }
  const src = withParam(url, "net=1"), said = await ask(src);
  if (mine !== loadNumber()) return;
  if (said === "no") return end();
  if (said === "silence") return miss();
  broken++;
  loadAgain(src);
}

/** Does the server have it? One byte is asked for. */
async function ask(url: string): Promise<"yes" | "no" | "silence"> {
  try {
    const r = await fetch(url, { headers: { range: "bytes=0-0" }, signal: AbortSignal.timeout(ANSWER_MS) });
    void r.body?.cancel().catch(() => {});
    return r.ok ? "yes" : r.status >= 500 || r.status === 408 || r.status === 429 ? "silence" : "no";
  } catch {
    return "silence";
  }
}

/** Watch for a load that never resumes. */
export function watchStalls(failed: () => void) {
  onAudio("waiting", (el) => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      if (el !== getAudio() || el.paused || el.readyState >= 3) return;
      recover("stalled", failed);
    }, STALL_MS);
  });
  for (const ev of ["playing", "pause", "canplay", "emptied"] as const) onAudio(ev, () => clearTimeout(stallTimer));
  onAudio("playing", () => {
    retry.ok();
    broken = 0;
  });
}
