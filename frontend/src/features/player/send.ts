// Music sent to a device with its own player (Standalone, PLY-46): it goes on there by itself, and is paused here.
import { musicReceived, sendMusic, type SentMusic } from "@/api";
import { sessionRuns } from "@/app/sessionGate";
import { toastError } from "@/app/toast";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { getAudio, loadTrack } from "./engine";
import { snapshot } from "./snapshot";
import { notePress } from "./press";
import { findTrack, keyOf, listOf, me, remoteActive } from "./shared";

const START_MS = 7000;

/** Send what this player shows; true once it plays there. The server then pauses the shared player. `quiet`: a device that
 *  plays already keeps its own music. */
export async function sendTo(target: string, quiet: boolean): Promise<boolean> {
  // Another device's music is on the server already; one's own may be newer there or unknown to it.
  const { track } = usePlayer.getState();
  const own = snapshot(true), alone = { list: [keyOf(track)], order: [0], pos: 0, queue: [] }; // the list is unknown after a start
  const mine = remoteActive() ? {} : { ...("list" in own ? {} : alone), ...own, position: usePlayerTime.getState().currentTime };
  const ok = await sendMusic({ ...mine, device: me, target, quiet });
  if (!ok) toastError("Could not play there");
  return ok;
}

/** Music arrived for this device: it replaces what was here, and plays. Not during a Study session. */
export async function receiveMusic(m: SentMusic) {
  if (m.quiet && usePlayer.getState().playing) return void musicReceived({ id: m.id, ok: true });
  const track = m.track_id && !sessionRuns() ? await findTrack(m.track_id) : undefined;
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
