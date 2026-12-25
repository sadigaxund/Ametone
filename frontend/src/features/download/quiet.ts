import { pauseAudio } from "@/features/player/engine";

/** A song opens in Import: the music pauses, since the island is now that song's (its cover plays the preview). */
export const quiet = () => pauseAudio();
