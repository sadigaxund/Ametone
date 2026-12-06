import { usePlayer } from "@/stores/playerStore";
import { wakeOutput } from "./output";

/**
 * Ramp an audio element's volume linearly; handovers fade over 150 ms, never cut. Timers, not animation frames:
 * a background tab gets no frames, and its fade must still finish (throttled timers just make it coarser).
 */
export function fadeTo(el: HTMLAudioElement, target: number, ms: number, alive: () => boolean = () => true): Promise<void> {
  const from = el.volume;
  const t0 = performance.now();
  return new Promise((resolve) => {
    const step = () => {
      if (!alive()) return resolve();
      const k = Math.min(1, (performance.now() - t0) / ms);
      try {
        el.volume = from + (target - from) * k;
      } catch {
        /* volume is read-only on iOS: the switch is then a cut */
      }
      if (k < 1) setTimeout(step, 15);
      else resolve();
    };
    step();
  });
}

// Pause and play by hand fade (docs/background-design.md): out over 0.35 s, then pause; in over 0.25 s. A newer
// press cancels a fade still running, so quick presses never fight over the volume.
let gen = 0;
let fadingOut = false;

/** Playing as far as a press is concerned: a track fading out after Pause counts as paused. */
export const audibleIntent = (el: HTMLAudioElement) => !el.paused && !fadingOut;

/**
 * No fade while the page is not on screen (headphones, lock screen, notification): its timers run late or not at all
 * there, so a fade could hold the pause back for seconds (owner, 2026-12-06).
 */
const unseen = () => typeof document !== "undefined" && document.visibilityState !== "visible";

export function softPause(el: HTMLAudioElement) {
  const my = ++gen;
  if (el.paused) return;
  usePlayer.getState().patch({ playing: false }); // the button answers at the press, not after the fade
  if (unseen()) {
    fadingOut = false;
    el.pause();
    try {
      el.volume = 1;
    } catch {
      /* read-only on iOS */
    }
    return;
  }
  fadingOut = true;
  void fadeTo(el, 0, 350, () => my === gen).then(() => {
    if (my !== gen) return;
    fadingOut = false;
    el.pause();
    try {
      el.volume = 1;
    } catch {
      /* read-only on iOS */
    }
  });
}

export function softPlay(el: HTMLAudioElement) {
  const my = ++gen;
  fadingOut = false;
  const wasSilent = el.paused;
  const cut = unseen();
  try {
    if (wasSilent) el.volume = cut ? 1 : 0;
  } catch {
    /* read-only on iOS: plays at full volume at once */
  }
  if (wasSilent) {
    wakeOutput();
    void el.play().catch(() => {});
  }
  else usePlayer.getState().patch({ playing: true }); // pressed again mid fade-out: it never paused, no play event comes
  if (cut) {
    try {
      el.volume = 1;
    } catch {
      /* read-only on iOS */
    }
    return;
  }
  void fadeTo(el, 1, 250, () => my === gen);
}
