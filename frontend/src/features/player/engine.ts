// The single global library <audio> element. Plain TS, no React:
// it keeps playing across view switches because nothing here is tied to a component.
import { audioUrl, type LibraryItem } from "@/api";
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
    els.push(new Audio(), new Audio());
    bindElements(() => els);
  }
  return els;
};

/** The element playing the current track. Ask again each time: a crossfade swaps it. */
export function getAudio(): HTMLAudioElement {
  return all()[cur]!;
}
export const allAudio = () => all();

/**
 * Listen to the player's sound: both elements get the listener and only the playing one's events pass (the other is
 * silent, or a track fading out whose pause and end are not the player's).
 */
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

/**
 * Point the element at a track. `autoplay` mirrors `playById`; `startAt` is the resume position
 * (resume restores paused and does not arm the play count).
 */
export function loadTrack(track: LibraryItem, opts: { autoplay: boolean; startAt?: number }) {
  // The end of a track asked for a crossfade: the next one goes on the other element, this one fades out.
  if (takeFadeRequest() && opts.autoplay) {
    const old = getAudio();
    cur = 1 - cur;
    beginFade(old, getAudio());
  } else cutTail();
  const el = getAudio();
  armedStatId = opts.autoplay ? track.id : null;
  usePlayer.getState().patch({ track, loading: true });
  usePlayerTime.setState({ currentTime: 0, duration: 0 });
  const compact = streamCompact();
  beginListen(track, compact, opts.autoplay);
  const url = audioUrl(track);
  // A file on this phone (docs/plan.md 9c) has no server query to add the Compact choice to.
  const net = compact && url.includes("?") ? `${url}&q=compact` : url;
  el.dataset.server = net; // the player's one retry goes here (recover.ts), also when a stored copy was playing
  const token = ++loads;
  opening = opts.autoplay;
  if (APP_BUILD && url.includes("?")) {
    // The app has no service worker: a copy stored on this device plays from there (features/offline/appCopy.ts).
    void storedCopy(track, compact).then((blob) => token === loads && start(el, blob ?? net, opts));
  } else start(el, net, opts);
}

let loads = 0;
/** A track asked to play whose address is still being looked up (the app reads its stored copies first). */
let opening = false;

/** This device makes the sound, or is about to. */
export const soundsHere = () => opening || (els.length > 0 && !getAudio().paused);

/** The player closed: a load still on its way starts nothing. */
export const dropLoad = () => {
  loads++;
  opening = false;
};

function start(el: HTMLAudioElement, src: string, opts: { autoplay: boolean; startAt?: number }) {
  opening = false;
  setSource(el, src);
  if (opts.startAt) {
    const startAt = opts.startAt;
    el.addEventListener(
      "loadedmetadata",
      () => {
        try {
          el.currentTime = Math.min(startAt, Math.max(0, (el.duration || 1) - 0.5));
        } catch {
          /* ignore */
        }
      },
      { once: true },
    );
  }
  if (opts.autoplay) void el.play().catch(() => {});
}

export const pauseAudio = () => { if (els.length) getAudio().pause(); };
export const seekAudio = (seconds: number) => {
  cutTail();
  const el = getAudio();
  if (Number.isFinite(seconds)) el.currentTime = Math.max(0, seconds);
};
