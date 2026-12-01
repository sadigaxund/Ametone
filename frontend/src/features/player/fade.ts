/**
 * Ramp an audio element's volume linearly; handovers fade over 150 ms, never cut. Timers, not animation frames:
 * a background tab gets no frames, and its fade must still finish (throttled timers just make it coarser).
 */
export function fadeTo(el: HTMLAudioElement, target: number, ms: number): Promise<void> {
  const from = el.volume;
  const t0 = performance.now();
  return new Promise((resolve) => {
    const step = () => {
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
