import { isLinkId } from "@/features/guest/link";
// Play-ahead copies (owner, 2026-12-08): the next 2 tracks in the real play order (Up Next first, then the shuffled or
// list order) and the last 2 played are kept in the offline storage, so a track change or an address switch never
// waits on the network. They go through the offline engine like any copy: paused while a track loads, only on the
// allowed network, and never shown as kept.
import { usePlayer } from "@/stores/playerStore";

export const AHEAD = 2;

/** Play-ahead copies complete on this device (the Android app plays stored copies only from what is known complete). */
export const aheadReady = new Set<number>();
export const BEHIND = 2;

/** Library ids (server tracks only) to keep ahead and behind the playing track, nearest first. */
export function aheadIds(): number[] {
  const s = usePlayer.getState();
  const out: number[] = [];
  const add = (id: number | undefined) => {
    if (id && id > 0 && !isLinkId(id) && id !== s.track?.id && !out.includes(id)) out.push(id);
  };
  for (const q of s.queue) {
    if (out.length >= AHEAD) break;
    add(q.track.id);
  }
  for (let i = s.pos + 1; out.length < AHEAD && i < s.order.length; i++) add(s.list[s.order[i]!]?.id);
  if (s.repeat === "all") for (let i = 0; out.length < AHEAD && i < s.pos && i < s.order.length; i++) add(s.list[s.order[i]!]?.id);
  for (const t of s.history.slice(-BEHIND).reverse()) add(t.id);
  return out;
}

/** A key that changes when the ids above may change (the track, the queue, the order). */
export const aheadKey = () => {
  const s = usePlayer.getState();
  return `${s.track?.id ?? ""}|${s.pos}|${s.queue.map((q) => q.qid).join(",")}|${s.order.length}|${s.repeat}|${s.history.length}`;
};
