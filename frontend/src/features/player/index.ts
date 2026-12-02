export { PlayerChrome } from "./PlayerChrome";
export {
  playList, playShuffled, toggleTrack, togglePlay, enqueue, playNext, toggleFavorite, syncLibrary, updateTrack, step,
} from "./playback";
export { usePlayer, type QueueEntry, type SleepMode } from "@/stores/playerStore";

import * as playback from "./playback";
import { usePlayer } from "@/stores/playerStore";

/** Id of the loaded track (null when nothing is loaded). */
export const useCurrentTrackId = () => usePlayer((s) => s.track?.id ?? null);
/** True while the library audio is playing (not paused). */
export const useIsPlaying = () => usePlayer((s) => s.playing);

// Dev/test only: lets browser tests start playback before the Library view exists.
if (import.meta.env.DEV || import.meta.env.VITE_KIT) {
  // Test handle; the old name too until the release after the rename.
  (window as unknown as { __ametonePlayer: unknown; __youtifyPlayer: unknown }).__ametonePlayer = (window as unknown as { __youtifyPlayer: unknown }).__youtifyPlayer = { ...playback, store: usePlayer };
}
