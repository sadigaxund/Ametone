// What this device plays, as the server and the other devices hear it.
import { usePlayer } from "@/stores/playerStore";
import { audioPosition, getAudio } from "./engine";
import { withoutList } from "./keepList";
import { pressedHere, sharedListIds } from "./shared";
import { trackKey } from "@/util/trackKey";

let lastListSig = "";
/** The next report sends the whole list again. */
export const forgetSentList = () => void (lastListSig = "");

/** What this device plays, for the server. The play list only when it changed (or `full`). */
export function snapshot(full = false) {
  const p = usePlayer.getState();
  const el = getAudio();
  const ids = p.list.map(trackKey);
  const sig = `${ids.length}:${ids.join(",")}`;
  const withList = full || sig !== lastListSig || sharedListIds().join(",") !== ids.join(",");
  lastListSig = sig;
  const list = withoutList() ? {} : {
    pos: p.pos, order: p.order, queue: p.queue.map((e) => trackKey(e.track)), shuffle: p.shuffle, repeat: p.repeat, label: p.contextLabel,
    ...(withList ? { list: ids } : {}),
  };
  return {
    position: audioPosition() || 0, playing: !el.paused, pressed: pressedHere(), duration: Number.isFinite(el.duration) ? el.duration : 0,
    track_id: p.track ? trackKey(p.track) : null, ...list,
  };
}
