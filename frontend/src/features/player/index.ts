export { PlayerChrome } from "./PlayerChrome";
export {
  playList, playShuffled, playRow, togglePlay, enqueue, playNext, toggleFavorite, syncLibrary, updateTrack, step,
} from "./playback";
export { usePlayer, type QueueEntry, type SleepMode } from "@/stores/playerStore";

import * as playback from "./playback";
import { usePlayer } from "@/stores/playerStore";

// Dev/test only: lets browser tests start playback before the Library view exists.
if (import.meta.env.DEV || import.meta.env.VITE_KIT) {
  // Test handle.
  (window as unknown as { __ametonePlayer: unknown }).__ametonePlayer = { ...playback, store: usePlayer };
}
