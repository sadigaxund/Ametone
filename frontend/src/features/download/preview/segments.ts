import { serverFetch } from "@/api/server";
// Fetching and decoding preview segments (2 s of one mix), with a small in-flight limit and an LRU of decoded
// buffers. A segment is identified by `<mix id>#<index>`.
import { measureSegment } from "./bars";
import { segmentUrl, type Fx, type MixInfo, type PreviewSource } from "@/api/preview";

export interface Mix {
  id: string;
  src: PreviewSource;
  fx: Fx;
  info: MixInfo;
}

const MAX_IN_FLIGHT = 3;
const MAX_DECODED = 90; // about 3 minutes of audio across all mixes

type Job = { key: string; run: () => Promise<void>; urgent: boolean };

export class SegmentStore {
  private decoded = new Map<string, AudioBuffer>();
  private pending = new Map<string, Promise<AudioBuffer | null>>();
  private queue: Job[] = [];
  private inFlight = 0;

  constructor(
    private readonly ctx: () => AudioContext,
    private readonly range: () => { start: number; end: number },
    private readonly onError: (msg: string) => void,
  ) {}

  /** Decoded segment, or undefined while it is not here yet. */
  get(mix: Mix, i: number): AudioBuffer | undefined {
    const k = `${mix.id}#${i}`;
    const b = this.decoded.get(k);
    if (b) {
      this.decoded.delete(k); // LRU: most recent last
      this.decoded.set(k, b);
    }
    return b;
  }

  /** Start fetching (no-op when present or pending). `urgent` jumps the queue. */
  request(mix: Mix, i: number, urgent = false): Promise<AudioBuffer | null> {
    const k = `${mix.id}#${i}`;
    const have = this.decoded.get(k);
    if (have) return Promise.resolve(have);
    const p = this.pending.get(k);
    if (p) {
      if (urgent) this.promote(k);
      return p;
    }
    if (i < 0 || i * mix.info.segment_seconds >= mix.info.seconds) return Promise.resolve(null);
    const promise = new Promise<AudioBuffer | null>((resolve) => {
      const run = async () => {
        try {
          const res = await serverFetch(segmentUrl(mix.src, mix.fx, i, this.range(), !urgent));
          if (res.status === 416) return resolve(null);
          if (!res.ok) throw new Error((await res.text()) || `${res.status}`);
          const buf = await this.ctx().decodeAudioData(await res.arrayBuffer());
          this.keep(k, buf);
          measureSegment(mix, i, buf);
          resolve(buf);
        } catch (e) {
          console.warn("Preview segment failed", e);
          this.onError("The preview could not load");
          resolve(null);
        } finally {
          this.pending.delete(k);
        }
      };
      const job = { key: k, run, urgent };
      if (urgent) this.queue.unshift(job);
      else this.queue.push(job);
      this.pump();
    });
    this.pending.set(k, promise);
    return promise;
  }

  /** Forget everything (new source). */
  clear() {
    this.decoded.clear();
    this.queue = [];
  }

  private promote(k: string) {
    const idx = this.queue.findIndex((j) => j.key === k);
    if (idx > 0) this.queue.unshift(...this.queue.splice(idx, 1));
  }

  private pump() {
    while (this.inFlight < MAX_IN_FLIGHT && this.queue.length) {
      const job = this.queue.shift()!;
      this.inFlight++;
      void job.run().finally(() => {
        this.inFlight--;
        this.pump();
      });
    }
  }

  private keep(k: string, buf: AudioBuffer) {
    this.decoded.set(k, buf);
    while (this.decoded.size > MAX_DECODED) {
      const oldest = this.decoded.keys().next().value;
      if (oldest === undefined) break;
      this.decoded.delete(oldest);
    }
  }
}
