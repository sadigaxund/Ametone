// Music sent to a device with its own player (Play Separately, PLY-46): it goes on there by itself, and is paused here.
import { musicReceived, sendMusic, type SentMusic } from "@/api";
import { toastError } from "@/app/toast";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { getAudio, loadTrack } from "./engine";
import { snapshot } from "./handover";
import { notePress } from "./press";
import { keyOf, libraryItems, listOf, me, remoteActive } from "./shared";

const START_MS = 7000;

/** Send what this player shows. The server pauses the shared player once the other device plays. */
export async function sendTo(target: string) {
  // Another device's music is on the server already; one's own may be newer there or unknown to it.
  const { track } = usePlayer.getState();
  const own = snapshot(true), alone = { list: [keyOf(track)], order: [0], pos: 0, queue: [] }; // the list is unknown after a start
  const mine = remoteActive() ? {} : { ...("list" in own ? {} : alone), ...own, position: usePlayerTime.getState().currentTime };
  if (!(await sendMusic({ ...mine, device: me, target }))) toastError("Could not play there");
}

/** Music arrived for this device: it replaces what was here, and plays. */
export async function receiveMusic(m: SentMusic) {
  const track = libraryItems().find((t) => keyOf(t) === m.track_id);
  if (!track) return void musicReceived({ id: m.id, ok: false });
  notePress();
  usePlayer.getState().patch({ ...listOf(m, m.list), track });
  loadTrack(track, { autoplay: true, startAt: m.position });
  const until = Date.now() + START_MS;
  const timer = setInterval(() => {
    const el = getAudio(), plays = !el.paused && el.readyState >= 3 && usePlayer.getState().track?.id === track.id;
    if (!plays && Date.now() < until) return;
    clearInterval(timer);
    void musicReceived({ id: m.id, ok: plays });
  }, 100);
}
