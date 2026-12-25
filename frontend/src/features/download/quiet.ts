import { pauseAudio } from "@/features/player/engine";
import { pauseSound, useStudySound } from "@/features/study/sound";

/** A song opens in Import: the music pauses, since the island is now that song's (its cover plays the preview). */
export const quiet = () => {
  pauseAudio();
  if (useStudySound.getState().playing) pauseSound();
};
