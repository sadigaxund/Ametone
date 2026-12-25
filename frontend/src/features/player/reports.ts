// Tells the server what this device plays: on every change and every 15 s, and that it stops when the page is left.
import { sessionHolds } from "@/app/sessionGate";
import { postShared } from "@/api";
import { sendReport } from "@/api/server";
import { usePlayer } from "@/stores/playerStore";
import { controlling } from "./controlState";
import { audioPosition, getAudio, onAudio } from "./engine";
import { claimAgain, handoverBusy, takeOver } from "./handover";
import { me, onAsk, onRejoin, onState, onUnowned, sharedPlaying, useShared } from "./shared";
import { forgetSentList, snapshot } from "./snapshot";

const REPORT_MS = 15_000; // while playing; three missed ones show as not answering (playback.SILENT_S)

let pending: ReturnType<typeof setTimeout> | null = null;
/** Report soon (changes come in bursts: a new track sets several fields at once). */
export function reportSoon(delay = 250) {
  const { state, connected } = useShared.getState();
  if (!connected || state?.active !== me || handoverBusy() || controlling()) return;
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    if (!useShared.getState().connected) return;
    void postShared("report", { device: me, ...snapshot() }).then((r) => {
      if (!r.ok && r.state) void onState(r.state); // another device took over meanwhile
    });
  }, delay);
}

let started = false;
/** Reports while active (every 15 s and on changes), and answer "play on this device" from another device's list. */
export function startReports() {
  if (started) return;
  started = true;
  for (const ev of ["play", "pause", "seeked", "loadedmetadata"] as const) onAudio(ev, () => reportSoon());
  usePlayer.subscribe((s, prev) => {
    if (s.track?.id !== prev.track?.id || s.pos !== prev.pos || s.order !== prev.order || s.queue !== prev.queue
      || s.shuffle !== prev.shuffle || s.repeat !== prev.repeat || s.list !== prev.list) reportSoon();
  });
  setInterval(() => !getAudio().paused && reportSoon(0), REPORT_MS);
  onAsk((s) => {
    const take = () => void takeOver(() => {}, sharedPlaying(s));
    if (!sharedPlaying(s) || !sessionHolds(take)) take();
  });
  onUnowned((s) => void claimAgain(s));
  onRejoin(() => {
    if (!usePlayer.getState().track) return;
    forgetSentList();
    reportSoon(0);
  });
  // Closing or leaving the page stops its sound: the others hear it at once, not only when its reports are missed.
  window.addEventListener("pagehide", () => {
    if (useShared.getState().state?.active === me) sendReport("/playback/report", { device: me, playing: false, position: audioPosition() || 0 }, true);
  });
  // Never let a reload drop the list from the server's view: the first report after becoming active sends it.
  useShared.subscribe((s, prev) => {
    if (s.state?.active === me && prev.state?.active !== me) forgetSentList();
  });
}

// Starts timers and listeners once per page: a hot update would add a second set, so reload instead (dev only).
if (import.meta.hot) import.meta.hot.dispose(() => location.reload());
