// The server's import queue (feature "import-queue"): links sent once, imported on the server; this page follows it,
// takes the library's new rows as they come and, on a server without a library, the finished files into the phone.
import { create } from "zustand";
import { apiGet, apiPost, type SourceSearchResult } from "@/api";
import { hasFeature } from "@/api/compat";
import { isProcessing } from "@/api/server";
import { useConfig } from "@/app/configStore";
import { queryClient } from "@/app/queryClient";
import { toastInfo } from "@/app/toast";
import { libraryKey } from "@/features/library/data";
import { keepProcessed } from "../phone/keepProcessed";

export type QueueState = "waiting" | "working" | "retrying" | "done" | "already" | "failed" | "notfound" | "ready";

export interface QueueItem {
  id: string;
  url: string;
  video_id: string;
  title: string;
  author: string;
  thumbnail?: string;
  /** 0-100 while it is worked on. */
  progress?: number;
  /** It failed in an earlier run: listed, not counted in this one. */
  old?: boolean;
  later: boolean;
  state: QueueState;
  /** Why it failed, in our own words. */
  reason: string;
  /** On a server without a library: the finished file to take. */
  file?: string;
  filename?: string;
}

interface QueueStatus {
  items: QueueItem[];
  active: boolean;
}

export const useImportQueue = create<QueueStatus & { quiet: boolean; lost: boolean }>(() => ({ items: [], active: false, quiet: false, lost: false }));

export const hasQueue = () => hasFeature(useConfig.getState().config, "import-queue");

let timer: number | undefined;
let taking = false;

/** Send links to the queue and follow it; `quiet`: no word when it is done (Skip and Cancel in a review). */
export async function sendToQueue(rows: SourceSearchResult[], later: boolean, quiet = false) {
  const items = rows.map((r) => ({ url: r.url, title: r.title, author: r.author, duration: r.duration, thumbnail: r.thumbnail }));
  const st = await apiPost<QueueStatus & { added: number }>("/import-queue", { items, later });
  useImportQueue.setState({ quiet: quiet && !useImportQueue.getState().active });
  if (!quiet && !st.added) toastInfo("Nothing new to add, all are in the library"); // the pill says the rest
  apply(st);
}

const ended = (it: QueueItem) => !["waiting", "working", "retrying"].includes(it.state);

/** Which track of this run is worked on, of how many, and how much of the run is done (0-100). */
export function queueCount(items: QueueItem[]) {
  const run = items.filter((it) => !it.old && it.state !== "already");
  const done = run.filter(ended).length, now = run.find((it) => it.state === "working")?.progress ?? 0;
  return { at: Math.min(run.length, done + 1), total: run.length, pct: run.length ? ((done + now / 100) / run.length) * 100 : 0 };
}

const change = async (path: string, body?: object) => apply(await apiPost<QueueStatus>(`/import-queue/${path}`, body ?? {}));
/** Drop what waits; the track being worked on finishes. */
export const stopQueue = () => change("stop");
export const retryItem = (id: string) => change("retry", { ids: [id] });
/** Forget the ones that could not be imported. */
export const clearFailed = () =>
  change("dismiss", { ids: useImportQueue.getState().items.filter((it) => it.state === "failed" || it.state === "notfound").map((it) => it.id) });

/** Look at the queue now and keep looking while it works (also after a reload). No answer: the count is not shown
 *  (`lost`) and the server is asked again until it answers. */
export function followQueue() {
  if (!hasQueue()) return;
  void apiGet<QueueStatus>("/import-queue").then(apply, () => {
    if (!useImportQueue.getState().active) return;
    useImportQueue.setState({ lost: true });
    window.clearTimeout(timer);
    timer = window.setTimeout(followQueue, 3000);
  });
}

function apply(st: QueueStatus) {
  const was = useImportQueue.getState();
  const newlyIn = st.items.filter((it) => it.state === "done" && was.items.find((w) => w.id === it.id)?.state !== "done");
  // The list is fetched as changes (`?since=`): this costs only the new rows.
  if (newlyIn.length) void queryClient.invalidateQueries({ queryKey: libraryKey });
  useImportQueue.setState({ items: st.items, active: st.active, lost: false });
  void takeReady(st.items);
  if (was.active && !st.active && !was.quiet) tell(st.items);
  window.clearTimeout(timer);
  if (st.active || st.items.some((it) => it.state === "ready")) timer = window.setTimeout(followQueue, 2000);
}

/** A server without a library made the files: into the phone's Music Folder, then the server forgets them. */
async function takeReady(items: QueueItem[]) {
  if (taking || !isProcessing()) return;
  const ready = items.filter((it) => it.state === "ready" && it.file);
  if (!ready.length) return;
  taking = true;
  try {
    for (const it of ready) {
      await keepProcessed(it.file!, it.filename ?? "", it.later);
      await apiPost("/import-queue/dismiss", { ids: [it.id] });
    }
  } catch (e) {
    console.warn("Taking an imported file failed", e);
  } finally {
    taking = false;
  }
}

/** The end of a run; what could not be imported stays in the pill. */
function tell(items: QueueItem[]) {
  const n = (s: QueueState) => items.filter((it) => it.state === s).length;
  const added = n("done") + n("ready"), later = items.some((it) => it.later);
  if (document.querySelector("[data-import-pill][data-state=open]")) return; // the open list says it
  if (added) toastInfo(later ? `Sent ${added} track${added === 1 ? "" : "s"} to Unresolved` : `Added ${added} track${added === 1 ? "" : "s"} to your library`);
}
