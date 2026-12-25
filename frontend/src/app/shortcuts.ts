// Keys outside text fields and controls: Space plays or pauses (Import's preview while it has one, else the player),
// the arrows seek, Shift with the arrows changes track, Ctrl+S (Cmd+S) presses Import's Save.
import { seekTo, togglePreview } from "@/features/download/preview/controller";
import { previousOrRestart, seek, step, togglePlay } from "@/features/player/playback";
import { useStudy } from "@/features/study/session";
import { toggleSound } from "@/features/study/sound";
import { studyIslandNow, toggleTimer } from "@/features/study/study";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { usePreview } from "@/stores/previewStore";
import { useSource } from "@/stores/downloadSource";

const CONTROL = "input, textarea, select, button, a[href], [contenteditable], [role=button], [role=slider], [role=tab], [role=menuitem], [role=option], [role=switch], [role=checkbox], [role=radio], [role=combobox], [role=textbox]";
const SEEK_S = 5;

/** Space during a session: its timer in Study, its sound elsewhere. */
const toggleSpace = () => (useStudy.getState().full || /^#\/study/.test(location.hash) ? toggleTimer() : toggleSound());

const inImport = () => /^#\/(import|download|library\/edit\/\d)/.test(location.hash);
// The players are dialogs too, but their keys are these.
const overlayOpen = () => !!document.querySelector('[role="dialog"]:not([data-player], [data-study-full]), [role="alertdialog"], [role="menu"], [role="listbox"]');

function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "s") {
    const save = inImport() ? document.querySelector<HTMLButtonElement>("button[data-save]:not(:disabled)") : null;
    if (save) {
      e.preventDefault();
      save.click();
    }
    return;
  }
  if (mod || e.altKey) return;
  const at = e.target instanceof Element ? e.target : null;
  if (at?.closest(CONTROL) || overlayOpen()) return;
  const playerOpen = !!document.querySelector("[data-player]");
  const preview = !playerOpen && inImport() && useSource.getState().loaded && useSource.getState().canPreview;
  const study = !preview && studyIslandNow(); // a session runs: the keys are Study's, not the paused track's
  const track = !study && !!usePlayer.getState().track;
  if (e.key === " ") {
    if (!preview && !track && !study) return;
    e.preventDefault();
    if (preview) togglePreview();
    else if (study) toggleSpace();
    else togglePlay();
  } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const dir = e.key === "ArrowRight" ? 1 : -1;
    if (e.shiftKey) {
      if (!track) return;
      e.preventDefault();
      if (dir > 0) step(1);
      else previousOrRestart();
    } else if (preview) {
      e.preventDefault();
      seekTo(Math.max(0, usePreview.getState().currentTime + dir * SEEK_S));
    } else if (track) {
      e.preventDefault();
      seek(Math.max(0, usePlayerTime.getState().currentTime + dir * SEEK_S));
    }
  }
}

/** Listen for the keys; returns the way to stop. */
export function startShortcuts(): () => void {
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}
