// The phone editor's own player: the picked file or the phone's track as it is, without effects.
import { create } from "zustand";
import { audioUrl } from "@/api";
import { fileSrc } from "@/api/local/native";
import { sessionHolds } from "@/app/sessionGate";
import { addSound, soundStarts, soundStops, watchElement } from "@/app/sounds";
import { useMeta } from "@/stores/downloadMeta";
import { useEditTrack } from "@/stores/editTrack";
import { usePhoneImport } from "@/stores/phoneImport";
import { cancelReview, nextReviewItem, skipReviewItem } from "../review";
import { meterElement } from "./meter";

export const usePhonePlay = create<{ playing: boolean }>(() => ({ playing: false }));

let el: HTMLAudioElement | null = null;
let meter: ReturnType<typeof meterElement> | null = null;

addSound("phone", { giveWay: () => el?.pause() });

/** Stop and let go of the file: the next one plays its own audio. */
export function stopPhonePlay() {
  el?.pause();
  meter?.close();
  el = meter = null;
  soundStops("phone");
  usePhonePlay.setState({ playing: false });
}

export function togglePhonePlay() {
  if ((!el || el.paused) && sessionHolds(togglePhonePlay)) return;
  const ed = useEditTrack.getState().editing, file = usePhoneImport.getState().file;
  if (!el) {
    const src = ed?.phone ? audioUrl(ed.detail) : file && fileSrc(file.uri);
    if (!src) return;
    const mine = (el = watchElement(new Audio(src)));
    // The logo and the backdrop follow it; its own play / pause events keep the button true.
    meter = meterElement(mine, () => { if (mine.paused) togglePhonePlay(); });
    mine.onplay = () => { usePhonePlay.setState({ playing: true }); soundStarts("phone"); };
    mine.onpause = mine.onended = () => { usePhonePlay.setState({ playing: false }); if (el === mine) soundStops("phone"); };
  }
  if (el.paused) void el.play();
  else el.pause();
}

export function cancelPhoneFile() {
  stopPhonePlay();
  void cancelReview();
  usePhoneImport.setState({ file: null });
  useMeta.getState().resetFields();
}

/** Several picked in This Phone search: Skip and Save move to the next file. */
export function nextPhoneFile(skipped = false) {
  stopPhonePlay();
  void (skipped ? skipReviewItem() : nextReviewItem());
}
