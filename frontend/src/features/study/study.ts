// Study as a whole: the timer (session.ts) with its sound (sound.ts), and who gives way to whom.
import { create } from "zustand";
import { holdForStudy } from "@/features/ambient/engine";
import { pauseLive, useLive } from "@/features/backdrop/live";
import { stopPlayback as stopPreview } from "@/features/download/preview/controller";
import { getAudio, soundsHere } from "@/features/player/engine";
import { softPause, softPlay } from "@/features/player/fade";
import { holdIdleStop } from "@/features/player/idleStop";
import { usePlayer } from "@/stores/playerStore";
import { usePreview } from "@/stores/previewStore";
import { setStudyPrefs, useStudyPrefs, type SoundKind } from "./prefs";
import { onSessionEnd, pauseSession, resumeSession, startSession, useStudy } from "./session";
import { startStudySync } from "./syncLog";
import { endSound, hush, onStudySounds, pauseSound, resumeSound, startSound, useStudySound } from "./sound";

/** Whose sound the island shows during a session: Study's, or the player's once its music was started. */
const useOwner = create<{ music: boolean; trying: boolean }>(() => ({ music: false, trying: false }));

/** The island is Study's: a session runs, and the player's own music was not started since. With None it is the player's. */
export function useStudyIsland(): boolean {
  const on = useStudy((s) => !!s.s), music = useOwner((s) => s.music), hasTrack = usePlayer((s) => !!s.track);
  const none = useStudyPrefs((s) => s.sound === "none");
  return on && !(hasTrack && (none || music));
}
export const studyIslandNow = () => {
  const hasTrack = !!usePlayer.getState().track;
  return !!useStudy.getState().s && !(hasTrack && (useStudyPrefs.getState().sound === "none" || useOwner.getState().music));
};

const hold = () => holdForStudy(useOwner.getState().trying || (!!useStudy.getState().s && useStudyPrefs.getState().sound !== "none"));

export function begin() {
  startSession();
  useOwner.setState({ music: false });
  startSound();
}

let musicToo = false; // your own song, paused with the timer

/** The big button: the timer and whatever sounds, together. */
export function toggleTimer() {
  const { s } = useStudy.getState();
  if (!s) return begin();
  if (s.endsAt) {
    pauseSession();
    hush();
    musicToo = soundsHere();
    if (musicToo) softPause(getAudio());
    return;
  }
  resumeSession();
  if (musicToo && !studyIslandNow()) {
    musicToo = false;
    if (!soundsHere()) softPlay(getAudio());
    return;
  }
  const snd = useStudySound.getState();
  if (snd.wanted || snd.kind === "none") {
    useOwner.setState({ music: false });
    resumeSound(); // after a reload the sound is not there yet
  }
}

/** Radio, Playlist, Ambience or None in the Sound card. */
export function chooseKind(sound: SoundKind) {
  setStudyPrefs({ sound });
  if (!useStudy.getState().s) return;
  useOwner.setState({ music: false });
  if (sound === "none") endSound();
  else startSound();
}

// ---- Trying a station or mix while its list is open ----
let musicWas = false;
export function openList() {
  musicWas = soundsHere();
  useOwner.setState({ trying: true });
}
export function closeList() {
  useOwner.setState({ trying: false });
  const heard = useStudySound.getState().wanted;
  if (useStudy.getState().s) return;
  endSound();
  if (heard && musicWas && !soundsHere()) softPlay(getAudio());
}

let started = false;
/** Once, from the app shell. */
export function startStudy() {
  if (started) return;
  started = true;
  startStudySync();
  holdIdleStop(() => !!useStudy.getState().s);
  onStudySounds(() => {
    useOwner.setState({ music: false });
    if (soundsHere()) softPause(getAudio());
    pauseLive();
    stopPreview();
    hold();
  });
  onSessionEnd(() => {
    useOwner.setState({ music: false });
    endSound();
  });
  useOwner.subscribe(hold);
  useStudy.subscribe((a, b) => { if (!a.s !== !b.s) hold(); });
  useStudyPrefs.subscribe((a, b) => { if (a.sound !== b.sound) hold(); });
  // One is heard at a time: the player's music started here, or Import's preview, quiets Study's sound.
  usePlayer.subscribe((a, b) => {
    if (a.playing && !b.playing && soundsHere()) {
      if (useStudySound.getState().wanted) pauseSound();
      if (useStudy.getState().s) useOwner.setState({ music: true });
    }
    if (!a.track && b.track) useOwner.setState({ music: false });
  });
  const preview = (a: { playing: boolean }, b: { playing: boolean }) => { if (a.playing && !b.playing && useStudySound.getState().playing) pauseSound(); };
  usePreview.subscribe(preview);
  useLive.subscribe(preview);
  hold();
}
