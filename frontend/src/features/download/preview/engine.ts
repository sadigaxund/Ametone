// Dual-<audio> preview engine (plain TypeScript), a port of the original ping-pong logic: ACTIVE keeps playing while
// IDLE buffers + seeks the new mix, then the roles swap (`adopt`); switch tokens abort stale handoffs; resume position
// = max(live playhead, range start) + 0.65 s; promote when the incoming clock advances > 0.04 s (1500 ms fallback).
// R6: a mix still rendering is a growing non-seekable stream (`partial`); `upgradeStream` reloads the final file.
// R15: while on a tail, `origin` maps element time to source time; handover.ts aligns the clocks before a swap.

import { bufferedEnd, codecDelay, finalSrc, reloadInPlace, seekThen, whenReady, type PlayOpts } from "./audioHelpers";
import type { EngineHooks } from "./engineHooks";
import { wireElement } from "./wireElement";

const RESUME_OFFSET = 0.65;
const LOOP_GUARD = 0.04;
const PROMOTE_FALLBACK_MS = 1500;
const SAME_URL_NUDGE = 0.3;

export class PreviewEngine {
  /** Audible element. */
  active: HTMLAudioElement;
  /** Element buffering the next mix. */
  idle: HTMLAudioElement;
  readonly elements: HTMLAudioElement[];
  currentSrc = "";
  isStreaming = false;
  /** The active element plays a growing (non-seekable) render; reload it when the render is done. */
  partial = false;
  /** Source time at the active element's position 0 (0 normally, the start of the tail while on a tail). */
  origin = 0;
  delay = 0; // codec delay of the active mix (`codecDelay`)
  /** The active element's own `src` while it plays a tail ("" otherwise); retired when it stops being audible. */
  tailSrc = "";
  private switchToken = 0;

  constructor(private readonly hooks: EngineHooks) {
    this.active = new Audio();
    this.idle = new Audio();
    this.idle.preload = "auto";
    this.idle.crossOrigin = this.active.crossOrigin;
    this.elements = [this.active, this.idle];
    this.elements.forEach((el) => wireElement(this, el, hooks));
  }

  get paused(): boolean {
    return this.active.paused;
  }
  /** The playhead in source time: `origin + element.currentTime`. Every consumer reads this, never the element. */
  get currentTime(): number {
    return this.origin + this.active.currentTime;
  }
  /** Invalidate any in-flight handoff (also starts a new one's token). */
  beginSwitch(): number {
    return ++this.switchToken;
  }
  isStale(token: number): boolean {
    return token !== this.switchToken;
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
  playPreview(url: string, seekTo?: number | null, opts: PlayOpts = {}) {
    const h = this.hooks;
    const wantStart = seekTo != null ? seekTo : h.rangeStart();

    // Case 1: that mix is already on the active element; replay in place.
    if (url === this.currentSrc && this.active.src && !opts.reload) {
      if (Math.abs(this.currentTime - wantStart) > SAME_URL_NUDGE) {
        if (wantStart >= this.origin) {
          try { this.active.currentTime = wantStart - this.origin; } catch { /* ignore */ }
        } else {
          this.seek(wantStart);
        }
      }
      this.startEl(this.active);
      return;
    }

    // Case 2: switch to a new mix, gaplessly.
    const token = ++this.switchToken;
    const stale = () => token !== this.switchToken;
    this.currentSrc = url;
    if (!opts.reload) {
      this.isStreaming = true;
      h.onLoadingChange(true);
    }

    const active = this.active; // keeps playing right up to the swap
    const incoming = this.idle; // loads the new mix, then becomes active

    const resumePos = () => {
      if (opts.exact) return wantStart - (opts.origin ?? 0); // a reload onto the final file keeps the exact playhead
      const live = active.src && active.currentTime > 0 ? this.currentTime : wantStart;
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
      this.adopt(incoming, { origin: opts.origin ?? 0, partial: !!opts.partial, tailSrc: opts.src && opts.origin ? opts.src : "", delay: codecDelay(url) });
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

    if (opts.src) {
      // A tail seek reuses an element that still holds a loaded mix: reset it, or whenReady would fire on the old one.
      incoming.removeAttribute("src");
      incoming.load();
    }
    whenReady(incoming, startIncoming);
    incoming.src = opts.src ?? (opts.partial ? url : finalSrc(url));
    incoming.load();
  }

  /** The role swap: `incoming` becomes the audible element, the old one goes idle (shared by every handoff). */
  adopt(incoming: HTMLAudioElement, o: { origin: number; partial: boolean; tailSrc: string; delay: number; mix?: string }) {
    const old = this.active;
    if (old !== incoming) {
      try { old.pause(); } catch { /* ignore */ }
    }
    const retired = this.tailSrc;
    this.active = incoming;
    this.idle = old;
    if (o.mix) this.currentSrc = o.mix;
    this.origin = o.origin;
    this.delay = o.delay;
    this.partial = o.partial;
    this.tailSrc = o.tailSrc;
    this.isStreaming = false;
    this.hooks.onLoadingChange(false);
    this.hooks.onPlaying();
    if (retired && retired !== o.tailSrc) this.hooks.onTailRetired(retired);
  }

  /** User paused: cancel any handoff and pause. */
  pause() {
    this.switchToken++;
    this.active.pause();
  }

  seek(t: number) {
    if (this.origin > 0) {
      // On a tail only [origin, buffered end] exists: anything else is a new tail (a short load, user-initiated).
      const rel = t - this.origin;
      if (rel >= 0 && rel <= bufferedEnd(this.active) - 0.5) {
        try { this.active.currentTime = rel; } catch { /* ignore */ }
      } else if (!this.hooks.onTailSeek(t)) {
        this.hooks.onSeekBlocked(t);
      }
      return;
    }
    if (this.partial && t > bufferedEnd(this.active) - 0.5) {
      this.hooks.onSeekBlocked(t);
      return;
    }
    try { this.active.currentTime = t; } catch { /* ignore */ }
  }

  /**
   * The render finished: move the active element from the growing stream onto the final,
   * Range-seekable file at `at` (default: where it is now). Playing -> gapless handoff via
   * the normal switch; paused -> reload in place without starting playback.
   */
  upgradeStream(url: string, at?: number | null) {
    const pos = at != null ? at : this.currentTime;
    if (!this.active.paused) {
      this.playPreview(url, pos, { reload: true, exact: at != null });
      return;
    }
    this.switchToken++;
    this.partial = false;
    this.origin = 0;
    this.delay = codecDelay(url);
    reloadInPlace(this.active, finalSrc(url), pos);
    this.dropTail();
  }

  /** Forget the tail the active element played (it now holds the final file). */
  dropTail() {
    const retired = this.tailSrc;
    this.tailSrc = "";
    if (retired) this.hooks.onTailRetired(retired);
  }

  /** Keep the playhead inside a new range (updateRangeUI's last step). */
  clampIntoRange(start: number, end: number) {
    if (this.active.paused) return;
    const cur = this.currentTime;
    if (cur < start || cur > end) this.seek(start);
  }

  /** A fresh source: forget the loaded mix so the next Play loads again. */
  forgetSource() {
    this.currentSrc = "";
    this.origin = 0;
  }

  stopPlayback() {
    this.isStreaming = false;
    this.switchToken++; // cancel any in-flight handoff
    this.elements.forEach((a) => {
      try { a.pause(); a.volume = 1; a.playbackRate = 1; } catch { /* ignore */ }
    });
    this.origin = 0;
    this.dropTail();
    this.hooks.onStopped();
  }
}
