import { deleteOpenOriginal } from "../phone/deleteOriginals";
import { keepProcessed } from "../phone/keepProcessed";
import { isProcessing } from "@/api/server";
import { downloadFileUrl, getProgress, save, savePeek } from "@/api";
import { confirm } from "@/app/confirm";
import { playDoneSound } from "@/features/ambient/done";
import { useConfig } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { useSource } from "@/stores/downloadSource";
import { usePipeline } from "@/stores/pipelineStore";
import { keepWhole } from "@/features/picture/whole";
import { useMeta } from "@/stores/downloadMeta";
import { stopPlayback } from "../preview/controller";
import { buildSaveBody, buildSaveParams } from "./saveParams";
import { nextReviewItem, reviewing } from "../review";

const POLL_MS = 500;
let poll: ReturnType<typeof setInterval> | null = null;
let run = 0;

export function stopSavePoll() {
  run++;
  if (poll) clearInterval(poll);
  poll = null;
}

/** Hidden `<a download>` click that hands a browser-mode file to the browser. */
function triggerBrowserDownload(path: string, filename: string) {
  const a = document.createElement("a");
  a.href = downloadFileUrl(path, filename);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

const randomSession = () => Math.random().toString(36).substring(7);

/** Reviewing several one by one: a finished save opens the next (review.ts). */
const afterSaved = () => { if (reviewing()) void nextReviewItem(); };

/** The Download button: peek, confirm overwrite, poll `/progress/{id}`, POST `/save`. */
export async function startSave() {
  const src = useSource.getState();
  if (src.busy && !src.sourceId && !src.url) {
    toastInfo("Still looking up the link");
    return;
  }
  if (!src.sourceId && !src.url) {
    toastError("Paste a link or drop an audio file first");
    return;
  }
  stopPlayback();
  const sessionId = randomSession();
  const pl = usePipeline.getState();
  pl.patch({ saving: true, success: false, failed: false, savePct: 0, saveFrom: src.isCached ? 50 : Math.min(50, pl.pct) });

  const params = buildSaveParams(sessionId);
  const body = buildSaveBody(), cover = useMeta.getState().thumbBase64;

  // Server-save mode: same source + cut + name-deriving metadata UPDATES an existing track.
  const cfg = useConfig.getState().config;
  if (cfg && !cfg.browser_download_mode && !isProcessing()) {
    try {
      const peek = await savePeek(params, body);
      if (peek.exists) {
        const name = peek.title || peek.filename || "this track";
        const ok = await confirm({
          title: "Overwrite existing track?",
          description: `"${name}" is already in the library. Saving will overwrite it (play stats and favorite are kept).`,
          confirmLabel: "Overwrite",
        });
        if (!ok) {
          pl.patch({ saving: false });
          return;
        }
      }
    } catch {
      /* peek is best-effort; never block the save */
    }
  }

  // The bar shows progress only once the save is sure to go ahead.
  pl.show();
  if (src.isCached) {
    pl.patch({ cache: "done", connectorDone: true, process: "active" });
    pl.progress(50, "Processing…");
  } else {
    pl.patch({ cache: "active" });
    pl.progress(2, "Downloading…");
  }

  stopSavePoll();
  const mine = run;
  let triggered = false;

  poll = setInterval(() => {
    getProgress(sessionId)
      .then((data) => {
        if (mine !== run) return;
        const p = usePipeline.getState();
        if (data.status === "caching") {
          p.patch({ cache: "active" });
          p.progress((data.progress || 0) * 0.5, `Downloading ${Math.round(data.progress || 0)}%`);
        } else if (data.status === "processing") {
          if (!useSource.getState().isCached) {
            useSource.getState().patch({ isCached: true });
            p.patch({ cache: "done", connectorDone: true });
          }
          p.patch({ process: "active" });
          p.progress(50 + (data.progress || 0) * 0.5, `Processing ${Math.round(data.progress || 0)}%`);
        } else if (data.status === "uploading") {
          // Remote library: the finished file goes to the library server.
          p.progress(99, `Uploading to the library ${Math.round(data.progress || 0)}%`);
        } else if (data.status === "finished" && !triggered) {
          triggered = true;
          stopSavePoll();
          p.patch({ saving: false, cache: "done", process: "done", connectorDone: true });
          p.progress(100, "Done");
          void playDoneSound();
          if (data.track_id) void keepWhole({ kind: "track", id: data.track_id }, cover);
          // Delete After Import: the original on this phone goes; on a processing-only server
          // only once its copy is in the Music Folder.
          if (!(data.browser_download && isProcessing())) deleteOpenOriginal();
          if (data.browser_download && data.path && isProcessing()) {
            // A processing-only server: the finished file goes into this phone's Music Folder.
            const name = data.filename ?? "";
            keepProcessed(data.path, name).then(
              () => { deleteOpenOriginal(); p.patch({ success: true }); toastInfo("Saved to your Music Folder"); afterSaved(); },
              (e: unknown) => toastFail("The file could not be saved to your Music Folder", "keepProcessed failed", e),
            );
          } else if (data.browser_download && data.path) {
            const name = data.filename ?? "";
            triggerBrowserDownload(data.path, name);
            toastInfo("File saved, downloading it now");
            afterSaved();
          } else {
            p.patch({ success: true });
            toastInfo("Saved to your library");
            afterSaved();
          }
        } else if (data.status === "error") {
          stopSavePoll();
          toastFail("The server could not save this track", "Save failed", data.message);
          p.patch({ saving: false, failed: true });
          p.hide();
        }
      })
      .catch(() => {
        /* poll errors are swallowed */
      });
  }, POLL_MS);

  try {
    await save(params, body);
  } catch (err) {
    if (mine !== run) return;
    toastFail("The server could not save this track", "Save request failed", err);
    usePipeline.getState().patch({ saving: false, failed: true });
    stopSavePoll();
    usePipeline.getState().hide();
  }
}
