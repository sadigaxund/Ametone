// The one-clock preview player (AGENTS.md "Preview playback rules"). Every mix is decoded 2 s segments scheduled
// on ONE AudioContext; the playhead is one number in song time. A mix plays through its own GainNode ("lane");
// switching starts the new mix at the identical sample and ramps both gains in AudioContext time.
import { getMixInfo, focusMix, type Fx, type PreviewSource } from "@/api/preview";
import { closeLane, fillLane, openLane, type Lane } from "./lanes";
import { SegmentStore, type Mix } from "./segments";

const LOOKAHEAD = 1.2; // seconds of audio scheduled ahead
const START_DELAY = 0.06; // a scheduled change lands this far after "now"
const SEEK_FADE = 0.005;
const TICK_MS = 40;

export interface PlayerHooks {
  range(): { start: number; end: number };
  onTime(songSeconds: number): void;
  onPlaying(playing: boolean): void;
  onWaiting(waiting: boolean): void;
  onError(message: string): void;
}

export class SegmentPlayer {
  blend = 0.15;
  private ctxObj: AudioContext | null = null;
  private master: GainNode | null = null;
  private meter: AnalyserNode | null = null;
  private store: SegmentStore;
  private lanes: Lane[] = [];
  private mix: Mix | null = null;
  private playing = false;
  private stalled = false;
  private anchorPos = 0;
  private anchorCtx = 0;
  private eff = 1;
  private seq = 0;
  private looping = false;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly h: PlayerHooks) {
    this.store = new SegmentStore(() => this.ctx(), () => h.range(), h.onError);
  }

  /** The mix being heard (the bars colour what was heard by it). */
  get mixId(): string | null {
    return this.mix?.id ?? null;
  }

  /** What is heard, for measuring it (the logo, the backdrop). */
  get analyser(): AnalyserNode {
    this.ctx();
    return this.meter!;
  }

  get paused() {
    return !this.playing;
  }
  /** The playhead in song seconds. */
  get currentTime(): number {
    if (!this.playing || this.stalled || !this.ctxObj) return this.anchorPos;
    return this.anchorPos + Math.max(0, this.ctxObj.currentTime - this.anchorCtx) * this.eff;
  }

  /** Play from `at` (song seconds), with `src`/`fx` as the mix. */
  async play(id: string, src: PreviewSource, fx: Fx, at: number) {
    const my = ++this.seq;
    this.h.onWaiting(true);
    const ctx = this.ctx();
    await ctx.resume();
    const mix = await this.load(id, src, fx);
    if (!mix || my !== this.seq) return;
    const first = await this.store.request(mix, this.segAt(mix, at), true);
    if (my !== this.seq) return;
    this.h.onWaiting(false);
    if (!first) return this.h.onError("Preview could not start.");
    this.mix = mix;
    void focusMix(src, fx).catch(() => {});
    this.startLane(mix, at, ctx.currentTime + START_DELAY, SEEK_FADE);
    this.playing = true;
    this.h.onPlaying(true);
    this.loop();
  }

  pause() {
    ++this.seq;
    if (!this.playing) return;
    this.anchorPos = this.currentTime;
    this.playing = false;
    this.stalled = false;
    this.fadeOutAll(SEEK_FADE);
    clearInterval(this.timer);
    this.h.onPlaying(false);
    this.h.onTime(this.anchorPos);
  }

  /** Forget the loaded mix and stop (new source / New). */
  stop() {
    this.pause();
    this.mix = null;
    this.anchorPos = 0;
    this.store.clear();
  }

  /** Move the playhead; a clean jump with a 5 ms fade. */
  async seek(p: number) {
    const { start, end } = this.h.range();
    p = Math.min(Math.max(p, start), Math.max(start, end - 0.05));
    if (!this.playing || !this.mix) {
      this.anchorPos = p;
      this.h.onTime(p);
      return;
    }
    const my = ++this.seq;
    const mix = this.mix;
    this.h.onWaiting(true);
    await this.store.request(mix, this.segAt(mix, p), true);
    if (my !== this.seq || !this.playing) return;
    this.h.onWaiting(false);
    const t = this.ctx().currentTime + START_DELAY;
    this.fadeOutAll(SEEK_FADE, t);
    this.startLane(mix, p, t, SEEK_FADE);
  }

  /** Switch to another mix at the playhead. Paused: just remembered for the next play. */
  async switchTo(id: string, src: PreviewSource, fx: Fx) {
    if (id === this.mix?.id) return;
    const my = ++this.seq;
    const mix = await this.load(id, src, fx);
    if (!mix || my !== this.seq) return;
    if (!this.playing) {
      this.mix = mix;
      return;
    }
    this.h.onWaiting(true);
    void focusMix(src, fx).catch(() => {});
    // Fetch where the playhead will be once the segment is here; retry if it ran past what we fetched.
    for (let tries = 0; tries < 6; tries++) {
      const t = this.ctx().currentTime + START_DELAY;
      const p = this.posAt(t);
      const i = this.segAt(mix, p);
      const [a, b] = [this.store.get(mix, i), this.nearEnd(mix, p) ? this.store.get(mix, i + 1) : true];
      if (a && b) {
        this.h.onWaiting(false);
        this.fadeOutAll(this.blend, t);
        this.mix = mix;
        this.startLane(mix, p, t, this.blend);
        return;
      }
      await Promise.all([this.store.request(mix, i, true), this.store.request(mix, i + 1, true)]);
      if (my !== this.seq || !this.playing) return;
    }
    this.h.onWaiting(false);
    this.h.onError("The new effect took too long to render.");
  }

  // ---------------------------------------------------------------------------------------------- internals

  private ctx(): AudioContext {
    if (!this.ctxObj) {
      this.ctxObj = new AudioContext({ latencyHint: "playback" });
      this.master = this.ctxObj.createGain();
      // Everything heard passes the meter, which the logo and the backdrop read (features/backdrop/live.ts).
      this.meter = this.ctxObj.createAnalyser();
      this.master.connect(this.meter);
      this.meter.connect(this.ctxObj.destination);
    }
    return this.ctxObj;
  }

  private async load(id: string, src: PreviewSource, fx: Fx): Promise<Mix | null> {
    if (this.mix?.id === id) return this.mix;
    try {
      return { id, src, fx, info: await getMixInfo(src, fx) };
    } catch (e) {
      this.h.onError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }

  private segAt = (mix: Mix, song: number) => Math.floor(song / mix.info.eff / mix.info.segment_seconds + 1e-9);
  private nearEnd = (mix: Mix, song: number) => (song / mix.info.eff) % mix.info.segment_seconds > mix.info.segment_seconds - 0.5;
  // Stalled, the playhead holds: a switch then starts the new mix where the old one stopped.
  private posAt = (ctxTime: number) => (this.stalled ? this.anchorPos : this.anchorPos + Math.max(0, ctxTime - this.anchorCtx) * this.eff);

  /** New lane playing `mix` from song second `p` at AudioContext time `t`, fading in over `fade`. */
  private startLane(mix: Mix, p: number, t: number, fade: number) {
    this.lanes.push(openLane(this.ctx(), this.master!, mix, p, t, fade));
    this.anchorPos = p;
    this.anchorCtx = t;
    this.eff = mix.info.eff;
    this.stalled = false;
    this.schedule();
  }

  /** Ramp every live lane to silence (from its current gain), then drop it. */
  private fadeOutAll(fade: number, at = this.ctx().currentTime) {
    for (const l of this.lanes) closeLane(this.ctx(), l, at, fade, () => (this.lanes = this.lanes.filter((x) => x !== l)));
  }

  /** Song time up to which the current mix is decoded without a gap, from the playhead. */
  readyUntil(): number {
    const mix = this.mix;
    if (!mix) return 0;
    const seg = mix.info.segment_seconds;
    let i = this.segAt(mix, this.currentTime);
    while (this.store.get(mix, i)) i++;
    return Math.min(i * seg, mix.info.seconds) * mix.info.eff;
  }

  private loop() {
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  private tick() {
    if (!this.playing) return;
    const { start, end } = this.h.range();
    const now = this.currentTime;
    if (!this.stalled && !this.looping && now >= end - 0.02) {
      this.looping = true; // the range loops, as before
      void this.seek(start).finally(() => (this.looping = false));
      return;
    }
    this.schedule();
    this.h.onTime(now);
  }

  private schedule() {
    const ctx = this.ctx();
    const { end } = this.h.range();
    const cur = this.current();
    for (const lane of this.lanes) {
      if (lane.dead) continue;
      const isCur = lane === cur;
      // Re-anchor BEFORE scheduling the segment that was late. Scheduled first, it would start "now" skipped
      // forward, and the re-anchored lane would start its next segment over it: two copies at once.
      if (isCur && this.stalled && this.store.get(lane.mix, this.segAt(lane.mix, lane.nextM * lane.mix.info.eff))) this.resume(lane);
      const r = fillLane(ctx, lane, this.store, ctx.currentTime + LOOKAHEAD, end);
      if (isCur && r === "late") this.stall(lane);
    }
  }

  private current(): Lane | undefined {
    return [...this.lanes].reverse().find((l) => !l.dead);
  }

  /** The next segment is late: hold the playhead (no time slip) until it arrives. */
  private stall(lane: Lane) {
    if (this.stalled) return;
    this.anchorPos = lane.nextM * lane.mix.info.eff;
    this.stalled = true;
    this.h.onWaiting(true);
  }

  private resume(lane: Lane) {
    const t = this.ctx().currentTime + START_DELAY;
    lane.base = t - lane.nextM;
    this.anchorPos = lane.nextM * lane.mix.info.eff;
    this.anchorCtx = t;
    this.stalled = false;
    this.h.onWaiting(false);
  }
}
