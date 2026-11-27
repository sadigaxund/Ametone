import { getTrack } from "@/api";
import { usePlayer } from "@/stores/playerStore";
import { loadTrack } from "./engine";
import { clearResume, readResume } from "./resume";

/** Boot (server-save mode): bring back the last track paused at its saved position. */
export async function restoreResume() {
  const saved = readResume();
  if (!saved || usePlayer.getState().track) return;
  try {
    const track = await getTrack(saved.id);
    if (usePlayer.getState().track) return; // the user started something meanwhile
    usePlayer.getState().patch({ list: [track], contextLabel: "" });
    loadTrack(track, { autoplay: false, startAt: saved.t });
  } catch {
    clearResume(); // the track is gone
  }
}
