// This device has its own player (Standalone) and others may control it (PLY-59): their presses are done here as if made
// here, and they hear what plays. The other side: controlling.ts.
import { noteUse } from "./idleStop";
import { tellControllers, type Press } from "@/api";
import { usePlayer } from "@/stores/playerStore";
import { audioPosition, getAudio, onAudio } from "./engine";
import { idleMs } from "./modes";
import { clearQueue, closePlayer, cycleRepeat, playFromQueue, playList, previousOrRestart, seek, setShuffle, setSleep, step, togglePlay } from "./playback";
import { reorderQueueTo } from "./queue";
import { playsSeparately } from "./separate";
import { findTracks, keyOf, me } from "./shared";

const REPORT_MS = 15_000;
let watched = false;
let lastList = "";
let fullNext = true;
const ack: Record<string, number> = {};

type Message = Press & { from?: string; seq?: number; now?: number };

/** A press from a device that controls this one. */
export function onControl(m: Message) {
  noteUse();
  doing = doing.then(() => obey(m)).catch((e: unknown) => console.warn("Press from another device failed", e));
}
let doing: Promise<void> = Promise.resolve(); // in the order they came

async function obey(m: Message) {
  if (!playsSeparately()) return;
  if (m.do === "hello" || m.do === "connect") fullNext = true;
  watched = true;
  await act(m);
  if (m.from && m.seq) ack[m.from] = Math.max(ack[m.from] ?? 0, m.seq);
  tellSoon(60);
}

async function act(m: Message) {
  const p = usePlayer.getState();
  switch (m.do) {
    case "play": {
      const wanted = m.list[m.index], tracks = await findTracks(m.list, wanted);
      const at = tracks.findIndex((t) => keyOf(t) === wanted);
      if (at >= 0) playList(tracks, at, m.label, m.shuffle === undefined ? {} : { shuffle: m.shuffle });
      return;
    }
    case "toggle": return void (p.playing !== m.playing && togglePlay());
    case "step": return step(m.delta);
    case "previous": return previousOrRestart();
    case "seek": return seek(m.position);
    case "shuffle": return setShuffle(m.on);
    case "repeat":
      for (let i = 0; i < 2 && usePlayer.getState().repeat !== m.repeat; i++) cycleRepeat();
      return;
    case "queue": {
      if (!m.queue.length) return clearQueue();
      const tracks = await findTracks(m.queue, m.queue.at(-1));
      return reorderQueueTo(() => tracks.map((track) => ({ qid: --qid, track })));
    }
    case "playQueued": return playFromQueue(m.index);
    case "sleep": return setSleep(m.sleep);
    case "close": return void (p.track && closePlayer());
  }
}
let qid = -1e6;

let pending: ReturnType<typeof setTimeout> | undefined;
function tellSoon(delay = 200) {
  if (!watched) return;
  clearTimeout(pending);
  pending = setTimeout(() => void tell(), delay);
}

async function tell() {
  const p = usePlayer.getState(), el = getAudio(), list = p.list.flatMap((t) => keyOf(t) ?? []), sig = list.join(",");
  const withList = fullNext || sig !== lastList;
  lastList = sig;
  fullNext = false;
  const n = await tellControllers({
    device: me, track_id: keyOf(p.track), position: audioPosition() || 0, duration: Number.isFinite(el.duration) ? el.duration : 0,
    playing: p.playing, loading: p.loading, pos: p.pos, order: p.order, queue: p.queue.flatMap((e) => keyOf(e.track) ?? []), shuffle: p.shuffle,
    repeat: p.repeat, label: p.contextLabel, sleep: p.sleep, sleepLeft: p.sleepEndsAt ? Math.max(0, p.sleepEndsAt - Date.now()) : 0,
    idle: p.playing ? 0 : idleMs(), ack, ...(withList ? { list } : {}),
  });
  if (n === 0) watched = false; // nobody controls it any more
  if (n === null && withList) fullNext = true;
}

const TOLD = ["track", "playing", "loading", "list", "pos", "order", "queue", "shuffle", "repeat", "sleep"] as const;

/** Once per page: every change is told while someone controls this device. */
export function startControlled() {
  for (const ev of ["seeked", "loadedmetadata"] as const) onAudio(ev, () => tellSoon());
  usePlayer.subscribe((s, prev) => { if (watched && TOLD.some((k) => s[k] !== prev[k])) tellSoon(); });
  setInterval(() => tellSoon(0), REPORT_MS);
}
