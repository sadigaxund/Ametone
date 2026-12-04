// When a Shared list ends while its page is open (G2, owner 2026-12-05): the page says so, what this browser already
// loaded keeps playing until the page is closed, and tracks it can no longer get are skipped quietly. When nothing is
// left that plays, the page shows the ended view. The server sends nothing new after the end (beyond its 15-minute
// grace for a song in progress); a fresh open shows the ended view.
import { create } from "zustand";
import { serverFetch } from "@/api/server";
import { guestPath } from "@/app/guest";
import { setFailHandler } from "@/features/player/events";
import { step } from "@/features/player/playback";
import { usePlayer } from "@/stores/playerStore";

export const useLinkEnd = create<{ ended: boolean; gone: boolean }>(() => ({ ended: false, gone: false }));

const POLL_MS = 2 * 60 * 1000; // also catches End Now and Extend from the owner
let timer: ReturnType<typeof setTimeout> | undefined;
let fails = 0;

function schedule(endsAt: number | null | undefined) {
  clearTimeout(timer);
  if (!endsAt) return;
  const ms = endsAt * 1000 - Date.now();
  if (ms <= 0) return end();
  timer = setTimeout(() => schedule(endsAt), Math.min(ms, 2 ** 31 - 1)); // long waits are re-armed
}

function end() {
  if (useLinkEnd.getState().ended) return;
  useLinkEnd.setState({ ended: true });
  fails = 0;
  setFailHandler(() => {
    const { list, queue, track } = usePlayer.getState();
    // Nothing left that plays: the end of the list (no Repeat), or a whole pass of failures (with Repeat).
    if (++fails > list.length + queue.length) return gone();
    step(1, true);
    if (usePlayer.getState().track?.id === track?.id) return gone();
    return true;
  });
}

function gone() {
  useLinkEnd.setState({ gone: true });
  return true;
}

/** Watch the link's end from its info (`ends_at`, unix seconds), polling for changes the owner makes. */
export function watchLinkEnd(endsAt: number | null | undefined) {
  schedule(endsAt);
  usePlayer.subscribe((s, p) => { if (s.playing && !p.playing) fails = 0; });
  setInterval(() => {
    if (useLinkEnd.getState().ended) return;
    serverFetch(guestPath("/api/info"))
      .then(async (r) => {
        if (r.status === 404) return end();
        if (r.ok) schedule(((await r.json()) as { ends_at?: number | null }).ends_at);
      })
      .catch(() => {}); // offline: the timer still knows the end
  }, POLL_MS);
}
