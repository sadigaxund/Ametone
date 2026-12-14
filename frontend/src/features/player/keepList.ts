// The list around the resume track, kept on this device: the next start has it, its order, Up Next and the modes again.
import { GUEST } from "@/app/guest";
import type { LibraryItem } from "@/api";
import { trackKey } from "@/features/library/filter";
import { usePlayer, type PlayerState, type RepeatMode } from "@/stores/playerStore";
import { borrowed } from "./engine";
import { identityOrder } from "./order";

const KEY = GUEST ? `ametone_resume.list.${GUEST}` : "ametone_resume.list";
const SAVE_MS = 250;
const HISTORY_KEPT = 50;

/** Tracks by `track_id`. `order` null: the list's own. */
interface Kept {
  /** The track playing then: another one now means the place below is a track further. */
  track: string;
  list: string[];
  order: number[] | null;
  pos: number;
  queue: string[];
  history: string[];
  historyPos: number[];
  shuffle: boolean;
  repeat: RepeatMode;
  label: string;
}

const FIELDS = ["track", "list", "order", "pos", "queue", "history", "shuffle", "repeat", "contextLabel"] as const;

function save(p: PlayerState) {
  try {
    if (!p.track) return localStorage.removeItem(KEY);
    if (p.track.file) return;
    const kept: Kept = {
      track: trackKey(p.track),
      list: p.list.map(trackKey), order: p.order.every((x, i) => x === i) ? null : p.order, pos: p.pos,
      queue: p.queue.map((e) => trackKey(e.track)), history: p.history.slice(-HISTORY_KEPT).map(trackKey), historyPos: p.historyPos.slice(-HISTORY_KEPT),
      shuffle: p.shuffle, repeat: p.repeat, label: p.contextLabel,
    };
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    /* storage blocked or full */
  }
}

let started = false;
/** Keep this device's own list as it changes; what another device plays is not kept. */
export function startKeepingList() {
  if (started) return;
  started = true;
  let last = usePlayer.getState();
  let timer: ReturnType<typeof setTimeout> | null = null;
  usePlayer.subscribe((s) => {
    if (timer || borrowed() || FIELDS.every((f) => s[f] === last[f])) return;
    timer = setTimeout(() => {
      timer = null;
      if (borrowed()) return;
      last = usePlayer.getState();
      save(last);
    }, SAVE_MS);
  });
}

function read(): Kept | null {
  try {
    const k = JSON.parse(localStorage.getItem(KEY) || "null") as Kept | null;
    return k && Array.isArray(k.list) && Array.isArray(k.queue) ? k : null;
  } catch {
    return null;
  }
}

/** The kept list around `track`, without tracks that are gone; null when nothing was kept. */
export function keptList(track: LibraryItem, byKey: Map<string, LibraryItem>): Partial<PlayerState> | null {
  const kept = read();
  if (!kept) return null;
  const list: LibraryItem[] = [];
  const moved = kept.list.map((k) => { const t = byKey.get(k); return t ? list.push(t) - 1 : -1; });
  const old = kept.order?.length === kept.list.length ? kept.order : identityOrder(kept.list.length);
  const still = (ids: number[]) => ids.map((i) => moved[i] ?? -1).filter((i) => i >= 0);
  const order = still(old);
  const upTo = still(old.slice(0, kept.pos + 1)).length - 1;
  const at = order.findIndex((i) => list[i] === track);
  const find = (keys: string[]) => keys.flatMap((k) => byKey.get(k) ?? []);
  return {
    list, order, pos: kept.track === trackKey(track) || at < 0 ? Math.max(0, upTo) : at,
    queue: find(kept.queue).map((t, i) => ({ qid: -1 - i, track: t })), history: find(kept.history ?? []),
    historyPos: order.length === old.length ? (kept.historyPos ?? []) : [],
    shuffle: !!kept.shuffle, repeat: kept.repeat === "all" || kept.repeat === "one" ? kept.repeat : "off", contextLabel: kept.label ?? "",
  };
}

/** The track that came back without its list: until the server's list is here, no report may replace that one. */
let alone: string | null = null;
export const cameBackAlone = (track: LibraryItem) => void (alone = trackKey(track));
export function withoutList(): boolean {
  const { track, list, queue } = usePlayer.getState();
  return !!alone && !!track && trackKey(track) === alone && list.length === 1 && !queue.length;
}
