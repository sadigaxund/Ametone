// The page's side of the music: loads each track's analysis (the server's envelope.py, or analyse.ts for the phone's
// files) and reads the player's clock; musicCore.ts turns them into motion.
import type { LibraryItem } from "@/api";
import { isPhoneLibrary, serverFetch } from "@/api/server";
import { GUEST, guestPath } from "@/app/guest";
import { guestFetch, linkEnvelopePath, shareOf } from "@/features/guest/link";
import { getAudio } from "@/features/player/engine";
import { usePlayer } from "@/stores/playerStore";
import { storedAnalysis } from "@/features/offline/analysisStore";
import { phoneAnalysis } from "./analyse";
import { setAnalysis, stepCore, type Analysis, type HitKind } from "./musicCore";

export { band3, measureSpectrum, music, NB, onHit, spectrumState, type Analysis, type HitKind, type SpectrumState } from "./musicCore";

const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

interface Wire {
  v?: number;
  fps: number;
  levels: string;
  spec?: string;
  spec_n?: number;
  hits: Record<HitKind, number[]>;
  bpm: number;
  phase: number;
}

const parse = (t: string | null): Wire | null => {
  try { return t ? (JSON.parse(t) as Wire) : null; } catch { return null; }
};
const fromWire = (w: Wire | null): Analysis | null =>
  w?.v === 2 ? { fps: w.fps, levels: unb64(w.levels), spec: w.spec ? unb64(w.spec) : null, specN: w.spec_n ?? 48, hits: w.hits, bpm: w.bpm, phase: w.phase } : null;
const readWire = (r: Response) => (r.ok ? (r.json() as Promise<Wire>).then(fromWire) : null);

const cache = new Map<string, Promise<Analysis | null>>();

/** A track's analysis (`spectrum`: with the 48-point spectrum), loaded once and kept for the last 12 tracks. */
export function loadAnalysis(track: LibraryItem, spectrum: boolean): Promise<Analysis | null> {
  const base = `${track.id}@${track.updated_at}`;
  const phone = !track.share && (!!track.file || track.id < 0 || isPhoneLibrary()); // a link track is analysed by its server
  const full = cache.get(`${base}@1`);
  if (full) return full; // the one with the spectrum serves both
  // The phone's own analysis always has the spectrum: one run serves both (it decodes the whole file).
  const key = `${base}@${spectrum || phone ? 1 : 0}`;
  let p = cache.get(key);
  if (!p) {
    // The phone's own files are analysed here: beside a server (negative ids) and in the phone's library without one
    // (every id; it has no server to ask).
    p = phone
      ? phoneAnalysis(track)
      : (track.share
        ? guestFetch(shareOf(track.share), linkEnvelopePath(track.share, track.updated_at || "", !!spectrum)).then(readWire).catch(() => null)
        : serverFetch(`${GUEST ? guestPath(`/api/envelope/${track.id}`) : `/library/${track.id}/envelope`}?v=${encodeURIComponent(track.updated_at || "")}${spectrum ? "&spectrum=1" : ""}`)
          .then(readWire)
          .catch(() => null)
          // The server does not answer (away) or cannot analyse: the copy kept with the offline audio, if any.
          .then(async (a) => a ?? (GUEST ? null : fromWire(parse(await storedAnalysis(track))))));
    // A failed load (the server away, a network error) is not remembered: the next ask tries again.
    const mine = p;
    void p.then((a) => { if (!a && cache.get(key) === mine) cache.delete(key); });
    cache.set(key, p);
    if (cache.size > 12) cache.delete(cache.keys().next().value!);
  }
  return p;
}

let current: { key: string; spec: boolean; has: boolean; at: number } = { key: "", spec: false, has: false, at: 0 };
let lastStep = 0;

/** Bring the page's music state up to now, for the logo; two callers in one frame step it once. `spectrum`: the 48-point
 *  spectrum is wanted too, and kept for the track. */
export function stepMusic(spectrum = false) {
  const nowMs = performance.now();
  if (nowMs - lastStep < 8 && !(spectrum && !current.spec)) return;
  const dt = lastStep ? Math.min(0.1, (nowMs - lastStep) / 1000) : 0;
  lastStep = nowMs;
  spectrum ||= current.spec;
  const { track, playing } = usePlayer.getState();
  const key = track ? `${track.id}@${track.updated_at}` : "";
  // Without an analysis (it failed, e.g. the server was away), ask again every 10 s while the track plays.
  const retry = !!track && playing && !current.has && nowMs - current.at > 10_000;
  if (current.key !== key || (spectrum && !current.spec) || retry) {
    if (current.key !== key) setAnalysis(null);
    current = { key, spec: spectrum, has: false, at: nowMs };
    if (track) void loadAnalysis(track, spectrum).then((a) => { if (current.key === key) { current.has = !!a; setAnalysis(a); } });
  }
  stepCore(track ? getAudio().currentTime : 0, !!(playing && track), dt);
}
