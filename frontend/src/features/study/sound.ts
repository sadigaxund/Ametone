// Study's sound: a radio station, a playlist, a mix, or nothing. One of them plays at a time, on its own elements, so the
// player keeps its track and place. `wanted`: the island's Pause clears it, the timer's Pause does not.
import { create } from "zustand";
import { artistText, trackTitle, type LibraryItem } from "@/api";
import { toastError } from "@/app/toast";
import { mixById, MIXES } from "@/features/ambient/mixes";
import { useAmbientPrefs } from "@/features/ambient/prefs";
import { audio, setVolume, startVoice, type Voice } from "@/features/ambient/voice";
import { fadeTo } from "@/features/player/fade";
import { playlistTracks, trackAddress } from "./list";
import { claimMedia, releaseMedia } from "./media";
import { setStudyPrefs, useStudyPrefs, type SoundKind } from "./prefs";
import { allStations } from "./stations";

export interface StudySound {
  kind: SoundKind;
  title: string;
  sub: string;
  track: LibraryItem | null;
  playing: boolean;
  loading: boolean;
  wanted: boolean;
}

const SILENT: StudySound = { kind: "none", title: "", sub: "", track: null, playing: false, loading: false, wanted: false };
export const useStudySound = create<StudySound>(() => SILENT);

const FADE_S = 0.6;
const MIX_FADE_S = 6;
const RADIO_TRIES = 3;
const RADIO_WAIT_MS = 3000;

let el: HTMLAudioElement | null = null;
let voice: Voice | null = null;
let gen = 0; // a newer press ends what an older one was still loading
let fades = 0; // what the element plays next ends a fade still running on it
let turn: ReturnType<typeof setTimeout> | undefined;
let again: ReturnType<typeof setTimeout> | undefined;
let tries = 0;
let list: { id: string; tracks: LibraryItem[]; at: number } | null = null;
let mixNow: string | null = null;

const set = (patch: Partial<StudySound>) => {
  useStudySound.setState(patch);
  const s = useStudySound.getState();
  if (s.kind !== "none" && s.title && (s.wanted || s.playing)) claimMedia(s.title, s.sub, s.track, s.playing, { play: () => resumeSound(), pause: pauseSound, step: stepSound });
};

function element(): HTMLAudioElement {
  if (el) return el;
  const a = (el = new Audio());
  a.addEventListener("playing", () => { tries = 0; set({ playing: true, loading: false }); });
  a.addEventListener("waiting", () => set({ loading: true }));
  a.addEventListener("ended", () => (useStudySound.getState().kind === "playlist" ? stepSound(1) : broke()));
  a.addEventListener("error", () => { if (a.getAttribute("src")) broke(); });
  return a;
}

/** The stream or file stopped answering: a station is tried again a few times, a playlist goes on with its next track. */
function broke() {
  const { kind, wanted } = useStudySound.getState();
  if (!wanted || (kind !== "radio" && kind !== "playlist")) return;
  if (tries++ < RADIO_TRIES) {
    set({ loading: true });
    clearTimeout(again);
    again = setTimeout(() => (kind === "radio" ? void play() : stepSound(1)), RADIO_WAIT_MS);
    return;
  }
  tries = 0;
  silence(0);
  set({ playing: false, loading: false, wanted: false });
  toastError(kind === "radio" ? "This station does not answer. Try another one." : "Could not play this playlist");
}

/** Everything of Study's that sounds fades out. */
function silence(seconds: number) {
  gen++;
  clearTimeout(turn);
  clearTimeout(again);
  voice?.stop(Math.max(0.05, seconds));
  voice = null;
  const a = el, my = ++fades;
  if (!a || a.paused) return;
  void fadeTo(a, 0, seconds * 1000, () => my === fades).then(() => {
    if (my !== fades) return;
    a.pause();
    a.volume = 1;
  });
}

let quietOthers = () => {};
/** What pauses the player, Import's preview and Background Sound before Study sounds. */
export const onStudySounds = (fn: () => void) => void (quietOthers = fn);

async function play() {
  const p = useStudyPrefs.getState(), kind = p.sound;
  const was = useStudySound.getState();
  if (kind === "none") return endSound();
  silence(FADE_S);
  const my = gen;
  quietOthers();
  const start = async (url: string) => {
    const a = element();
    if (my !== gen) return;
    fades++;
    a.volume = 1;
    a.src = url;
    await a.play().catch((e: DOMException) => {
      if (my === gen && e.name === "NotAllowedError") set({ playing: false, loading: false, wanted: false });
    });
  };
  if (kind !== "radio" && kind !== "playlist") el?.pause();
  if (kind === "radio") {
    set({ kind, title: p.station.name, sub: "Radio", track: null, wanted: true, loading: true, playing: was.playing && was.kind === kind });
    return start(p.station.url);
  }
  if (kind === "playlist") {
    if (!p.playlist) return set({ ...SILENT, kind, title: "No Playlist", sub: "Playlist" });
    const name = p.playlist.name;
    if (list?.id !== p.playlist.id) {
      set({ kind, title: name, sub: "Playlist", track: null, wanted: true, loading: true, playing: false });
      const tracks = await playlistTracks(p.playlist.id).catch(() => null);
      if (my !== gen) return;
      if (!tracks?.length) {
        toastError(tracks ? "This playlist has no tracks" : "Could not open this playlist");
        return set({ playing: false, loading: false, wanted: false });
      }
      list = { id: p.playlist.id, tracks, at: 0 };
    }
    const t = list.tracks[list.at]!;
    // The same track again after Pause: it goes on where it was.
    const same = was.track?.id === t.id && el?.getAttribute("src") && !el.ended && !el.error;
    set({ kind, title: trackTitle(t), sub: artistText(t), track: t, wanted: true, loading: !same, playing: !!same });
    if (same) {
      fades++;
      el!.volume = 1;
      return void el!.play().catch(() => {});
    }
    return start(await trackAddress(t));
  }
  const mix = mixById(p.order === "one" ? p.mix : (mixNow ?? p.mix))!;
  mixNow = mix.id;
  set({ kind, title: mix.name, sub: "Ambience", track: null, wanted: true, loading: true, playing: was.playing && was.kind === kind });
  const { ctx } = audio();
  setVolume(useAmbientPrefs.getState().volume);
  if (ctx.state !== "running") await ctx.resume().catch(() => {});
  const next = await startVoice(mix, was.playing && was.kind === kind ? MIX_FADE_S / 3 : FADE_S).catch(() => null);
  if (my !== gen) return void next?.stop(0.1);
  voice = next;
  set({ playing: !!next, loading: false, wanted: !!next });
  if (!next) return toastError("Could not load this mix");
  nextMixLater();
}

/** All in Turn and Shuffle: the next mix after the chosen time. */
function nextMixLater() {
  clearTimeout(turn);
  const { order, every } = useStudyPrefs.getState();
  if (order !== "one" && voice) turn = setTimeout(() => stepSound(1), every * 1000);
}

export const startSound = () => { mixNow = null; tries = 0; void play(); };

/** The island's Pause and a headset's: the sound alone. */
export function pauseSound() {
  hush();
  set({ wanted: false });
}
/** Quiet without forgetting that it should sound: the timer's Pause, a song opened in Import. */
export function hush() {
  if (useStudySound.getState().kind === "none") return;
  silence(FADE_S);
  if (useStudySound.getState().kind === "radio" && el) { // a live stream is not held open
    const a = el;
    setTimeout(() => { if (a.paused) { a.removeAttribute("src"); a.load(); } }, FADE_S * 1000 + 300);
  }
  set({ playing: false, loading: false });
}
export const resumeSound = () => void play();
export const toggleSound = () => (useStudySound.getState().playing || useStudySound.getState().loading ? pauseSound() : resumeSound());

/** The next or previous station, song or mix. */
export function stepSound(d: 1 | -1) {
  const p = useStudyPrefs.getState(), at = (i: number, n: number) => (((i + d) % n) + n) % n;
  if (p.sound === "radio") {
    const all = allStations(p.stations), now = all.findIndex((s) => s.id === p.station.id);
    const { id, name, url } = all[now < 0 && d < 0 ? all.length - 1 : at(now, all.length)]!;
    setStudyPrefs({ station: { id, name, url } });
    tries = 0;
  } else if (p.sound === "playlist") {
    if (list) list.at = at(list.at, list.tracks.length);
    if (list && list.tracks.length === 1 && el) el.removeAttribute("src"); // the only song starts over
  } else if (p.sound === "ambience") {
    const cur = mixNow ?? p.mix;
    let i = at(MIXES.findIndex((m) => m.id === cur), MIXES.length);
    if (p.order === "shuffle") while (MIXES[i]!.id === cur) i = Math.floor(Math.random() * MIXES.length);
    mixNow = MIXES[i]!.id;
    if (p.order === "one") setStudyPrefs({ mix: mixNow });
  }
  void play();
}

/** A pick in the Sound card: heard at once. A new pick starts at its beginning. */
export function pickSound(patch: Parameters<typeof setStudyPrefs>[0]) {
  if (patch.playlist && patch.playlist.id !== list?.id) list = null;
  if (patch.mix) mixNow = patch.mix;
  setStudyPrefs(patch);
  void play();
}
/** How long mixes play or in what order was changed. */
export const reorderSound = (patch: Parameters<typeof setStudyPrefs>[0]) => { setStudyPrefs(patch); nextMixLater(); };

export function endSound() {
  silence(FADE_S * 2);
  list = null;
  useStudySound.setState(SILENT);
  releaseMedia();
}
