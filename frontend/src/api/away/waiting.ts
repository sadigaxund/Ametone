// The waiting changes while the server is there: sent by themselves, and what the page shows of it.
import { create } from "zustand";
import type { LibraryList } from "../libraryChanges";
import { apiUrl } from "../server";
import { sendWaiting, takeSent } from "./send";
import { amend } from "./store";
import { pendingCount } from "./writes";

/** `stuck`: changes still waiting although the server is there and was asked to take them for a few minutes. */
export const useAway = create<{ away: boolean; since: string | null; pending: number; slow: boolean; stuck: number }>(() => ({ away: false, since: null, pending: 0, slow: false, stuck: 0 }));
/** Fired once the server answers again and the waiting changes were sent, and when some went late although it was
 *  there; `detail`: how many it refused. */
export const SERVER_BACK_EVENT = "ametone:server-back";

/** The desktop app's backend answers either way: it is asked whether the library's server does. */
export const relayOnline = () =>
  fetch(apiUrl("/remote/probe"), { method: "POST", signal: AbortSignal.timeout(15000) }).then((r) => r.json() as Promise<{ online?: boolean }>).then((st) => !!st.online).catch(() => false);

/** The waiting changes went out: the lists load again, whole when some of them were shown here only until now (a list
 *  asked for as changes would leave out a track the server did not change). */
export async function back() {
  const { refused } = await settle();
  window.dispatchEvent(new CustomEvent(SERVER_BACK_EVENT, { detail: refused }));
}
let whole = false;
/** True once after changes went out late: the library list is then asked for whole. */
export function takeWhole(): boolean {
  const was = whole;
  whole = false;
  return was;
}
async function settle() {
  const s = takeSent();
  if (s.late) {
    whole = true;
    await amend<LibraryList<{ id: number }>>("/library", (d) => ({ ...d, rev: undefined }));
  }
  useAway.setState({ pending: await pendingCount() });
  return s;
}

// Whatever still waits while the server is there goes by itself: at every start,
// when the network or the app comes back, and after a failure again with growing pauses.
const PAUSES = [5, 15, 60, 300];
const STUCK_AFTER = 180_000;
let tries = 0;
let firstTry = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
export function stopRetry() {
  clearTimeout(retry);
  tries = firstTry = 0;
}

export async function sendNow() {
  clearTimeout(retry);
  if (useAway.getState().away || !(await pendingCount())) return;
  const r = await sendWaiting();
  const { late, refused } = await settle();
  if (late && !useAway.getState().away) window.dispatchEvent(new CustomEvent(SERVER_BACK_EVENT, { detail: refused }));
  const left = useAway.getState().pending;
  if (r === "done" || !left) {
    useAway.setState({ stuck: 0 });
    return stopRetry();
  }
  if (r === "signed-out") return; // the sign-in page is up: its /config sends them
  firstTry ||= Date.now();
  useAway.setState({ stuck: Date.now() - firstTry >= STUCK_AFTER ? left : 0 });
  retry = setTimeout(() => void sendNow(), PAUSES[Math.min(tries++, PAUSES.length - 1)]! * 1000);
}
/** When the network or the app comes back, if `there` says the server has answered this page. */
export function watchWaiting(there: () => boolean) {
  const again = () => { if (there() && document.visibilityState === "visible") void sendNow(); };
  window.addEventListener("online", again);
  document.addEventListener("visibilitychange", again);
}
