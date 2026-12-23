// The sleep timer: a number of minutes, or the end of the track (events.ts stops there).
import { usePlayer } from "@/stores/playerStore";
import { controlling } from "./controlState";
import { drive } from "./controlling";
import { getAudio } from "./engine";

let sleepTimer: ReturnType<typeof setTimeout> | null = null;

export function setSleep(mode: "off" | number | "eot") {
  if (controlling()) return drive({ do: "sleep", sleep: mode });
  if (sleepTimer) clearTimeout(sleepTimer);
  sleepTimer = null;
  usePlayer.getState().patch({ sleep: mode, sleepEndsAt: typeof mode === "number" ? Date.now() + mode * 60 * 1000 : null });
  if (typeof mode === "number") {
    sleepTimer = setTimeout(() => {
      getAudio().pause();
      setSleep("off");
    }, mode * 60 * 1000);
  }
}
