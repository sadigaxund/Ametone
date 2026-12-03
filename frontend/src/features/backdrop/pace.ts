// How often the background draws (2026-12-04): at most 30 frames a second (it moves slowly), 15 while you scroll,
// drag or type (the page gets the time), 10 while the window is not focused. If the browser itself falls below
// about 24 frames a second for a few seconds, `share` drops to half (half the rain, mist every other frame) and comes
// back after a calm spell.

const BUSY_MS = 400;
let busyUntil = 0;
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  const busy = () => (busyUntil = performance.now() + BUSY_MS);
  window.addEventListener("scroll", busy, { capture: true, passive: true });
  window.addEventListener("wheel", busy, { passive: true });
  window.addEventListener("keydown", busy, { capture: true });
  window.addEventListener("pointermove", (e) => e.buttons && busy(), { passive: true });
}

export class Pacer {
  private last = 0;
  private slowFor = 0;
  private calmFor = 0;
  /** 1 = everything; 0.5 when the browser struggles. */
  share = 1;

  constructor() {
    listen();
  }

  /** Called on every animation frame with the browser's time; returns the seconds to advance, or 0 to skip. */
  step(now: number, frameGap: number): number {
    // The browser's own rate, from consecutive animation frames (skipped draws don't count).
    if (frameGap > 42) {
      this.slowFor += frameGap;
      this.calmFor = 0;
    } else {
      this.calmFor += frameGap;
      if (this.calmFor > 1500) this.slowFor = 0;
    }
    if (this.slowFor > 3000) this.share = 0.5;
    else if (this.calmFor > 10000) this.share = 1;
    const fps = now < busyUntil ? 15 : document.hasFocus() ? 30 : 10;
    const gap = now - this.last;
    if (gap < 1000 / fps - 4) return 0;
    this.last = now;
    return Math.min(0.1, gap / 1000);
  }
}
