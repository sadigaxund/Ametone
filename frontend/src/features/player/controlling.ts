// This device controls another one that has its own player (Standalone, PLY-59): presses go there, and this player shows
// what plays there. Its own music waits, paused, until the connection ends. The other side: controlled.ts.
import { pressThere, type ApartDevice, type ControlledState, type LibraryItem, type Press } from "@/api";
import { GIVE_UP_AFTER, retrying } from "@/app/retry";
import { toastInfo } from "@/app/toast";
import { usePlayer, usePlayerTime, type PlayerState } from "@/stores/playerStore";
import { controlling, lastControlled, onDevices, onOthersToo, setControlling } from "./controlState";
import { borrowed, setBorrowed } from "./engine";
import { sendTo } from "./send";
import { findTrack, freeze, listOf, me, onState, settleHere, useShared } from "./shared";
import { setSleep } from "./sleep";

const FORGET_MS = 20_000; // at a start: how long the device controlled before is looked for
const SILENT_MS = 45_000; // it plays and says nothing (it reports every 15 s)
const HOUR_MS = 3600_000;
const ANSWER_MS = 4000; // until then a state from before the last press is not shown

const OWN = ["track", "list", "contextLabel", "queue", "order", "pos", "history", "historyPos", "shuffle", "repeat"] as const;
let own: { player: Partial<PlayerState>; time: { currentTime: number; duration: number }; borrowed: boolean } | null = null;
let farList: string[] = [];
let seq = 0, pressedAt = 0, answered = 0, heard = 0;
/** Asks the device again by the shared schedule while it does not answer. */
const retry = retrying(() => { if (controlling()) drive({ do: "connect" }); });
let absent = true; // the device looked for was not there since: only then its being listed is news
let ticker: ReturnType<typeof setInterval> | undefined;

/** Pick a Standalone device in Play On. Music that plays here moves there; paused here, it keeps its own if it plays. */
export async function controlDevice(d: ApartDevice) {
  if (controlling()) endControl();
  const moves = usePlayer.getState().playing;
  if (!(await sendTo(d.id, !moves)) || !d.controls) return;
  await settleHere();
  begin(d);
  if (moves) usePlayer.getState().patch({ playing: true });
}

function begin(d: ApartDevice) {
  const p = usePlayer.getState();
  own = { player: Object.fromEntries(OWN.map((k) => [k, p[k]])), time: { ...usePlayerTime.getState() }, borrowed: borrowed() };
  if (p.sleep !== "off") setSleep("off");
  farList = [];
  heard = Date.now();
  answered = seq;
  absent = false;
  setControlling({ id: d.id, name: d.name, kind: d.kind });
  freeze();
  setBorrowed(true);
  drive({ do: "connect" });
}

/** Disconnect: that device plays on, and this one has its own player back, paused. `closing`: it closes as well.
 *  `lost`: it does not answer; it is controlled again when it is back, unless something was played here meanwhile. */
export function endControl(closing = false, lost = false) {
  const target = controlling();
  if (!target) return;
  if (!lost) drive({ do: closing ? "close" : "leave" });
  if (closing) drive({ do: "leave" });
  clearInterval(ticker);
  retry.ok();
  setControlling(null, lost);
  if (own) {
    usePlayer.getState().patch({ ...own.player, playing: false, loading: false, sleep: "off", sleepEndsAt: null });
    usePlayerTime.setState(own.time);
    setBorrowed(own.borrowed);
  }
  own = null;
  waiting = lost ? target.id : null;
  const { state, connected } = useShared.getState();
  absent = !connected || !state?.apart?.some((d) => d.id === target.id);
  if (state && connected && !closing) void onState(state); // what the others did meanwhile
}

/** Send a press, and show at once what it will do. */
export function drive(p: Press) {
  const target = controlling();
  if (!target) return;
  show(p);
  pressedAt = Date.now();
  const press = { ...p, device: me, target: target.id, seq: ++seq };
  sending = sending.then(() => pressThere(press)).then((ok) => { if (!ok && controlling()) missing(); });
}
/** One after the other: quick presses must not overtake each other. */
let sending: Promise<void> = Promise.resolve();

function show(p: Press) {
  const { patch } = usePlayer.getState();
  if (p.do === "toggle") patch({ playing: p.playing });
  else if (p.do === "seek") usePlayerTime.setState({ currentTime: p.position });
  else if (p.do === "repeat") patch({ repeat: p.repeat });
  else if (p.do === "shuffle") patch({ shuffle: p.on });
  else if (p.do === "sleep") patch({ sleep: p.sleep, sleepEndsAt: typeof p.sleep === "number" ? Date.now() + p.sleep * 60_000 : null });
  else if (p.do === "step") patch({ loading: true });
}

const keyOf = (t: LibraryItem) => t.track_id || t.youtube_id;

/** Play a list there, without the tracks that are only on this device. */
export function playThere(tracks: LibraryItem[], index: number, label: string, shuffle?: boolean) {
  const track = tracks[index];
  if (!track) return;
  if (!onOthersToo(track)) return toastInfo("This track is only on this device");
  const list = tracks.filter(onOthersToo);
  usePlayer.getState().patch({ track, playing: true, loading: true, contextLabel: label });
  usePlayerTime.setState({ currentTime: 0, duration: track.duration || 0 });
  drive({ do: "play", list: list.map(keyOf), index: list.indexOf(track), label, ...(shuffle === undefined ? {} : { shuffle }) });
}

export function queueThere(tracks: LibraryItem[]) {
  const there = tracks.filter(onOthersToo);
  if (there.length < tracks.length) toastInfo("This track is only on this device");
  usePlayer.getState().patch({ queue: there.map((track, i) => ({ qid: -1 - i, track })) });
  drive({ do: "queue", queue: there.map(keyOf) });
}

/** What plays there. */
export function onControlled(s: ControlledState) {
  if (s.device === waiting && !controlling()) back(s.device);
  if (s.device !== controlling()?.id) return;
  heard = Date.now();
  retry.ok();
  answered = Math.max(answered, s.ack[me] ?? 0);
  if (s.list) farList = s.list;
  if (answered < seq && Date.now() - pressedAt < ANSWER_MS) return;
  if (!s.track_id || (!s.playing && s.idle > HOUR_MS)) return endControl();
  void findTrack(s.track_id).then((track) => {
    if (s.device !== controlling()?.id || (answered < seq && Date.now() - pressedAt < ANSWER_MS)) return;
    if (!track) return endControl(); // not in the library this page knows
    usePlayer.getState().patch({
      ...listOf(s, farList), track, playing: s.playing, loading: s.loading, sleep: s.sleep,
      sleepEndsAt: typeof s.sleep === "number" ? Date.now() + s.sleepLeft : null,
    });
    setBorrowed(true);
    const at = heard, tick = () => usePlayerTime.setState({
      currentTime: Math.min(s.position + (s.playing && !s.loading ? (Date.now() - at) / 1000 : 0), s.duration || Infinity), duration: s.duration || track.duration || 0,
    });
    tick();
    clearInterval(ticker);
    if (s.playing) ticker = setInterval(tick, 500);
  });
}

/** It gave no answer, or is not listed: asked again, and after the last missed try it is off. */
function missing() {
  if (!retry.waiting && retry.miss() >= GIVE_UP_AFTER) endControl(false, true);
}

let waiting = lastControlled();
let ready = false;
/** This device's own track is back after a start: only now the device controlled before may be shown over it. */
export const controlReady = () => {
  ready = true;
  deviceSeen(useShared.getState().state?.apart ?? []);
};
/** Something was played here before that device was found: this one stays on its own. */
export const forgetControlled = () => { if (waiting) { waiting = null; setControlling(null); } };

function deviceSeen(apart: ApartDevice[]) {
  const target = controlling(), id = target?.id ?? waiting;
  if (!id) return;
  const there = apart.some((d) => d.id === id && d.controls), news = there && absent;
  if (there) absent = !target && !ready;
  else absent = true;
  if (target) {
    if (!there) missing();
    else if (news) retry.now(); // listed again: asked at once
  } else if (news && ready) back(id);
}

/** The device controlled before is there again: this player shows it once more. */
function back(id: string) {
  const d = useShared.getState().state?.apart?.find((x) => x.id === id && x.controls);
  if (!d || !ready) return;
  waiting = null;
  begin(d);
}

/** Once per page. */
export function startControlling() {
  onDevices(deviceSeen);
  if (waiting) setTimeout(() => { if (!controlling()) forgetControlled(); }, FORGET_MS);
  let wasConnected = true;
  useShared.subscribe(({ connected }) => {
    if (connected === wasConnected) return;
    wasConnected = connected;
    if (!connected) absent = true;
    if (!controlling()) return;
    if (connected) drive({ do: "connect" });
    else missing();
  });
  setInterval(() => {
    if (!controlling() || retry.waiting) return;
    const silent = usePlayer.getState().playing && Date.now() - heard > SILENT_MS;
    if (answered < seq ? Date.now() - pressedAt > ANSWER_MS : silent) missing();
  }, 1000);
}
