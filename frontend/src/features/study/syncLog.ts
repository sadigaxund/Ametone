// The time studied, kept on the server too (POST /stats/study): this device sends its own days, the answer is what the
// account's other devices have. Without a server, or with an older one, it stays on the device.
import { apiPost } from "@/api";
import { hasFeature } from "@/api/compat";
import { isPhoneLibrary } from "@/api/server";
import { useAway } from "@/api/away";
import { useConfig } from "@/app/configStore";
import { retrying } from "@/app/retry";
import { useStudy } from "./session";
import { onStudied, ownDays, setOthers, type Log } from "./log";

const DEVICE = "ametone.study.device";
const SENT = "ametone.study.sent";
const SOON_MS = 60_000; // while the timer runs, once a minute

function device(): string {
  let id = localStorage.getItem(DEVICE);
  if (!id) localStorage.setItem(DEVICE, (id = Array.from(crypto.getRandomValues(new Uint8Array(9)), (x) => x.toString(16).padStart(2, "0")).join("")));
  return id;
}

/** The server that keeps it, or null: the library's own when this app only passes requests on. */
function server(): string | null {
  const c = useConfig.getState().config;
  if (!c || isPhoneLibrary() || !hasFeature(c, "study")) return null;
  const mode = c.library?.mode;
  if (mode === "remote") return c.owner_features?.includes("study") ? "owner" : null;
  return mode === "local" ? (c.server_id ?? "here") : null;
}

/** Which of this device's days that server has as they are now: day -> seconds and rounds. */
type Sent = { at: string; days: Record<string, string> };
const sign = (d: Log[string]) => `${Math.round(d.s)}.${d.r}`;
function sent(at: string): Sent {
  try {
    const v = JSON.parse(localStorage.getItem(SENT) || "null") as Sent | null;
    if (v?.at === at) return v;
  } catch {
    /* sent again: the server counts a day once */
  }
  return { at, days: {} };
}

let busy = false, again = false;
let soon: ReturnType<typeof setTimeout> | undefined;
const retry = retrying(() => void syncStudy());

/** Send what is new and take what the other devices have. */
export async function syncStudy(): Promise<void> {
  clearTimeout(soon);
  soon = undefined;
  const at = server();
  if (!at) return;
  if (busy) return void (again = true);
  if (useAway.getState().away) return void retry.miss();
  busy = true;
  try {
    const was = sent(at), own = ownDays();
    const days = Object.fromEntries(Object.entries(own).filter(([k, d]) => was.days[k] !== sign(d)));
    const { others } = await apiPost<{ others: Log }>("/stats/study", { device: device(), days });
    localStorage.setItem(SENT, JSON.stringify({ at, days: { ...was.days, ...Object.fromEntries(Object.entries(days).map(([k, d]) => [k, sign(d)])) } }));
    setOthers(others);
    retry.ok();
  } catch {
    retry.miss();
  } finally {
    busy = false;
    if (again) {
      again = false;
      void syncStudy();
    }
  }
}

/** Once, from the app shell: what was studied goes out within a minute and as the timer stops, and what waits from before as the app opens. */
export function startStudySync() {
  onStudied(() => { soon ??= setTimeout(() => void syncStudy(), SOON_MS); });
  useStudy.subscribe((a, b) => { if (soon && b.s?.endsAt && (!a.s?.endsAt || a.s.phase !== b.s.phase)) void syncStudy(); });
  if (useConfig.getState().config) return void syncStudy();
  const stop = useConfig.subscribe((s) => {
    if (!s.config) return;
    stop();
    void syncStudy();
  });
}
