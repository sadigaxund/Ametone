// The server's import queue (feature "import-queue"): links sent once, imported on the server; this page follows it,
// takes the library's new rows as they come and, on a server without a library, the finished files into the phone.
import { create } from "zustand";
import { apiGet, apiPost, type SourceSearchResult } from "@/api";
import { hasFeature } from "@/api/compat";
import { isProcessing } from "@/api/server";
import { useConfig } from "@/app/configStore";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { libraryKey } from "@/features/library/data";
import { keepProcessed } from "../phone/keepProcessed";

export type QueueState = "waiting" | "working" | "retrying" | "done" | "already" | "failed" | "notfound" | "ready";

export interface QueueItem {
  id: string;
  url: string;
  video_id: string;
  title: string;
  author: string;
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

export const useImportQueue = create<QueueStatus & { quiet: boolean }>(() => ({ items: [], active: false, quiet: false }));

export const hasQueue = () => hasFeature(useConfig.getState().config, "import-queue");

let timer: number | undefined;
let taking = false;

/** Send links to the queue and follow it; `quiet`: no word when it is done (Skip and Cancel in a review). */
export async function sendToQueue(rows: SourceSearchResult[], later: boolean, quiet = false) {
  const items = rows.map((r) => ({ url: r.url, title: r.title, author: r.author, duration: r.duration }));
  const st = await apiPost<QueueStatus & { added: number }>("/import-queue", { items, later });
  useImportQueue.setState({ quiet: quiet && !useImportQueue.getState().active });
  if (!quiet) toastInfo(st.added ? `Adding ${st.added} track${st.added === 1 ? "" : "s"}, this takes a while` : "Nothing new to add, all are in the library");
  apply(st);
}

/** Look at the queue now and keep looking while it works (also after a reload). */
export function followQueue() {
  if (!hasQueue()) return;
  void apiGet<QueueStatus>("/import-queue").then(apply, () => undefined);
}

function apply(st: QueueStatus) {
  const was = useImportQueue.getState();
  const newlyIn = st.items.filter((it) => it.state === "done" && was.items.find((w) => w.id === it.id)?.state !== "done");
  // The list is fetched as changes (`?since=`): this costs only the new rows.
  if (newlyIn.length) void queryClient.invalidateQueries({ queryKey: libraryKey });
  useImportQueue.setState({ items: st.items, active: st.active });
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

function tell(items: QueueItem[]) {
  const n = (s: QueueState) => items.filter((it) => it.state === s).length;
  const added = n("done") + n("ready"), later = items.some((it) => it.later);
  if (added) toastInfo(later ? `Sent ${added} track${added === 1 ? "" : "s"} to Unresolved` : `Added ${added} track${added === 1 ? "" : "s"} to your library`);
  if (n("notfound")) toastError(`${n("notfound")} track${n("notfound") === 1 ? " was" : "s were"} not found in any of your sources`);
  if (n("failed")) toastError(`${n("failed")} track${n("failed") === 1 ? "" : "s"} could not be added`);
}
