// The player's two <audio> elements (a crossfade swaps them; `getAudio()` is the one playing now). Not tied to any
// component, so the music plays on across view switches.
import { audioUrl, type LibraryItem } from "@/api";
import { watchElement } from "@/app/sounds";
import { setSource } from "./output";
import { streamCompact } from "@/features/offline/streaming";
import { storedCopy } from "@/features/offline/appCopy";
import { APP_BUILD } from "@/app/appBuild";
import { beginListen } from "./listen";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { beginFade, bindElements, cutTail, takeFadeRequest } from "./crossfade";

// Two elements: one plays; the other takes the next track during a crossfade (crossfade.ts), then the two swap.
// Without a crossfade only the first is ever used.
const els: HTMLAudioElement[] = [];
let cur = 0;

const all = () => {
  if (!els.length) {
    els.push(watchElement(new Audio()), watchElement(new Audio()));
    bindElements(() => els);
  }
  return els;
};

/** The element playing the current track. Ask again each time: a crossfade swaps it. */
export function getAudio(): HTMLAudioElement {
  return all()[cur]!;
}
export const allAudio = () => all();

/** Listen to the player's sound: both elements get the listener, and only events of the one playing now pass. */
export function onAudio(type: keyof HTMLMediaElementEventMap, fn: (el: HTMLAudioElement, e: Event) => void) {
  for (const el of all()) el.addEventListener(type, (e) => { if (el === getAudio()) fn(el, e); });
}

/** Track whose play has not been counted yet (`playStatsArmed`). */
let armedStatId: number | null = null;
export const getArmedStatId = () => armedStatId;
export const disarmStat = () => {
  armedStatId = null;
};
/** The playing track's id changed on the server: its play still counts. */
export const followStat = (from: number, to: number) => {
  if (armedStatId === from) armedStatId = to;
};

/** Point the element at a track. `startAt` is the resume position; a resume restores paused and does not arm the play
 *  count. */
export function loadTrack(track: LibraryItem, opts: { autoplay: boolean; startAt?: number }) {
  // The end of a track asked for a crossfade: the next one goes on the other element, this one fades out.
  if (takeFadeRequest() && opts.autoplay) {
    const old = getAudio();
    cur = 1 - cur;
    beginFade(old, getAudio());
  } else cutTail();
  const el = getAudio();
  armedStatId = opts.autoplay ? track.id : null;
  onlyShown = false;
  startAt = opts.startAt ?? null;
  looking = true;
  opening = opts.autoplay;
  usePlayer.getState().patch({ track, loading: true });
  usePlayerTime.setState({ currentTime: 0, duration: 0 });
  const compact = streamCompact();
  beginListen(track, compact, opts.autoplay);
  const url = audioUrl(track);
  // A file on this phone has no server query to add the Compact choice to.
  const net = compact && url.includes("?") ? `${url}&q=compact` : url;
  el.dataset.server = net; // the player's one retry goes here (recover.ts), also when a stored copy was playing
  const token = ++loads;
  if (APP_BUILD && url.includes("?")) {
    // The app has no service worker: a copy stored on this device plays from there (features/offline/appCopy.ts).
    void storedCopy(track, compact).then((blob) => token === loads && start(el, blob ?? net));
  } else start(el, net);
}

let loads = 0;
/** A track asked to play whose address is still being looked up (the app reads its stored copies first). */
let opening = false;
let looking = false;
/** Where the loading track starts, until the element is there. */
let startAt: number | null = null;
/** The track on screen is another device's: the element does not hold it. */
let onlyShown = false;
export const borrowed = () => onlyShown;
export const setBorrowed = (on: boolean) => void (onlyShown = on);

/** The position in the track, also while it loads. */
export const audioPosition = () => startAt ?? getAudio().currentTime;

/** Play the track loaded here, at once or as soon as its address is known. */
export function playLoaded() {
  if (looking) opening = true;
  else void getAudio().play().catch(() => {});
}

/** This device makes the sound, or is about to. */
export const soundsHere = () => opening || (els.length > 0 && !getAudio().paused);

/** The playing track broke off: its place is kept until it is loaded again. */
export const holdPlace = () => void (startAt = audioPosition());
/** Load it again from `src` at that place; it plays on unless it was paused meanwhile. */
export function loadAgain(src: string) {
  const el = getAudio();
  holdPlace();
  opening = !el.paused;
  start(el, src);
}
/** Changes with every load: whether the track that failed is still the one wanted. */
export const loadNumber = () => loads;

/** The player closed: a load still on its way starts nothing. */
export const dropLoad = () => {
  loads++;
  opening = looking = false;
  startAt = null;
};

function start(el: HTMLAudioElement, src: string) {
  const play = opening;
  opening = looking = false;
  setSource(el, src);
  if (startAt !== null) {
    const token = loads;
    el.addEventListener("loadedmetadata", () => {
      if (token !== loads || startAt === null) return;
      try {
        el.currentTime = Math.min(startAt, Math.max(0, (el.duration || 1) - 0.5));
      } catch {
        /* ignore */
      }
      startAt = null;
    }, { once: true });
  }
  if (play) void el.play().catch(() => {});
}

export const pauseAudio = () => { if (els.length) getAudio().pause(); };
export const seekAudio = (seconds: number) => {
  cutTail();
  if (!Number.isFinite(seconds)) return;
  if (startAt !== null) startAt = Math.max(0, seconds);
  else getAudio().currentTime = Math.max(0, seconds);
};
