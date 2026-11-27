// Dual-<audio> preview engine. Plain TypeScript (no React); a line-for-line port of
// the ping-pong logic in static/preview.js so the timing stays identical:
//  - ACTIVE keeps playing while IDLE buffers + seeks the new mix, then the roles swap;
//  - switch tokens abort stale handoffs;
//  - seeks are re-issued every 80 ms (max 50 tries) until the playhead lands;
//  - resume position = max(live playhead, range start) + 0.65 s;
//  - promote when the incoming clock advances > 0.04 s, with a 1500 ms fallback.

import { seekThen, whenReady } from "./audioHelpers";

export interface EngineHooks {
  rangeStart(): number;
  rangeEnd(): number;
  duration(): number;
  /** Active element emitted `playing`, or a handoff completed. */
  onPlaying(): void;
  onPause(): void;
  onTime(current: number): void;
  onLoadingChange(loading: boolean): void;
  onError(message: string): void;
  /** `stopPlayback` finished resetting the audio side. */
  onStopped(): void;
}

const RESUME_OFFSET = 0.65;
const LOOP_GUARD = 0.04;
const PROMOTE_FALLBACK_MS = 1500;
const SAME_URL_NUDGE = 0.3;

export class PreviewEngine {
  /** Currently audible element (`previewAudio`). */
  active: HTMLAudioElement;
  /** Element buffering the next mix (`idleAudio`). */
  idle: HTMLAudioElement;
  /** Both elements, stable across swaps (`physAudio`). */
  readonly elements: HTMLAudioElement[];
  currentSrc = "";
  isStreaming = false;
  private switchToken = 0;

  constructor(private readonly hooks: EngineHooks) {
    this.active = new Audio();
    this.idle = new Audio();
    this.idle.preload = "auto";
    this.idle.crossOrigin = this.active.crossOrigin;
    this.elements = [this.active, this.idle];
    this.elements.forEach((el) => this.wire(el));
  }

  /** Events are ignored unless they come from the active element. */
  private wire(el: HTMLAudioElement) {
    const h = this.hooks;
    el.addEventListener("error", () => {
      if (el !== this.active) return;
      if (!el.src || el.src === window.location.href) return;
      h.onError(`Preview error: ${el.error ? el.error.message : "source failure"}`);
      this.isStreaming = false;
      this.stopPlayback();
    });
    el.addEventListener("playing", () => {
      if (el !== this.active) return;
      this.isStreaming = false;
      h.onPlaying();
    });
    el.addEventListener("timeupdate", () => {
      if (el !== this.active) return;
      const cur = el.currentTime;
      if (!h.duration()) return;
      if (cur >= h.rangeEnd() - LOOP_GUARD) {
        try { el.currentTime = h.rangeStart(); } catch { /* ignore */ }
        return;
      }
      h.onTime(cur);
    });
    el.addEventListener("pause", () => {
      if (el === this.active) h.onPause();
    });
    el.addEventListener("ended", () => {
      if (el !== this.active) return;
      try {
        el.currentTime = h.rangeStart();
        void el.play();
      } catch {
        this.stopPlayback();
      }
    });
  }

  get paused(): boolean {
    return this.active.paused;
  }
  get currentTime(): number {
    return this.active.currentTime;
  }
  /** Playback intent: playing OR a render still in flight (the element is paused by load()). */
  get hasIntent(): boolean {
    return this.isStreaming || !this.active.paused;
  }

  /** Start an element; swallow the benign AbortError from an interrupted play(). */
  private startEl(el: HTMLAudioElement) {
    const pr = el.play();
    if (pr) {
      pr.catch((e: unknown) => {
        const err = e as { name?: string; message?: string };
        if (err.name !== "AbortError") {
          this.hooks.onError(`Playback failed: ${err.message ?? "unknown"}`);
          this.stopPlayback();
        }
      });
    }
  }

  /** Play the preview at `seekTo` (defaults to range start). */
  playPreview(url: string, seekTo?: number | null) {
    const h = this.hooks;
    const wantStart = seekTo != null ? seekTo : h.rangeStart();

    // Case 1: that mix is already on the active element; replay in place.
    if (url === this.currentSrc && this.active.src) {
      if (Math.abs(this.active.currentTime - wantStart) > SAME_URL_NUDGE) {
        try { this.active.currentTime = wantStart; } catch { /* ignore */ }
      }
      this.startEl(this.active);
      return;
    }

    // Case 2: switch to a new mix, gaplessly.
    const token = ++this.switchToken;
    const stale = () => token !== this.switchToken;
    this.currentSrc = url;
    this.isStreaming = true;
    h.onLoadingChange(true);

    const active = this.active; // keeps playing right up to the swap
    const incoming = this.idle; // loads the new mix, then becomes active

    const resumePos = () => {
      const live = active.src && active.currentTime > 0 ? active.currentTime : wantStart;
      let pos = Math.max(live, h.rangeStart(), 0) + RESUME_OFFSET;
      const dur = incoming.duration;
      if (dur && Number.isFinite(dur)) pos = Math.min(pos, dur);
      return pos;
    };

    let swapped = false;
    const promote = () => {
      if (swapped) return;
      swapped = true;
      if (stale()) {
        try { incoming.pause(); } catch { /* ignore */ }
        return;
      }
      try { active.pause(); } catch { /* ignore */ }
      this.active = incoming;
      this.idle = active;
      this.isStreaming = false;
      h.onLoadingChange(false);
      h.onPlaying();
    };

    let started = false;
    const startIncoming = () => {
      if (started || stale()) return;
      started = true;
      seekThen(incoming, resumePos(), () => {
        if (stale()) {
          try { incoming.pause(); } catch { /* ignore */ }
          return;
        }
        incoming.volume = 1;
        const from = incoming.currentTime;
        const onFlow = () => {
          if (incoming.currentTime <= from + LOOP_GUARD) return; // not advancing yet
          incoming.removeEventListener("timeupdate", onFlow);
          promote();
        };
        incoming.addEventListener("timeupdate", onFlow);
        this.startEl(incoming);
        setTimeout(promote, PROMOTE_FALLBACK_MS);
      }, stale);
    };

    whenReady(incoming, startIncoming);
    incoming.src = url;
    incoming.load();
  }

  /** User paused: cancel any handoff and pause. */
  pause() {
    this.switchToken++;
    this.active.pause();
  }

  seek(t: number) {
    try { this.active.currentTime = t; } catch { /* ignore */ }
  }

  /** Keep the playhead inside a new range (updateRangeUI's last step). */
  clampIntoRange(start: number, end: number) {
    if (this.active.paused) return;
    const cur = this.active.currentTime;
    if (cur < start || cur > end) this.seek(start);
  }

  /** A fresh source: forget the loaded mix so the next Play loads again. */
  forgetSource() {
    this.currentSrc = "";
  }

  stopPlayback() {
    this.isStreaming = false;
    this.switchToken++; // cancel any in-flight handoff
    this.elements.forEach((a) => {
      try { a.pause(); a.volume = 1; } catch { /* ignore */ }
    });
    this.hooks.onStopped();
  }
}
