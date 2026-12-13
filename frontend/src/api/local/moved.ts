// Files of the phone's Music Folder that were moved or renamed outside the app (LIB-60): Android gives a file another
// address then. A scan's new files are matched with the tracks whose file is gone, so edits, plays, Favorites and
// playlist places stay with the track.
import type { PhoneTrack } from "./db";
import type { ScannedFile } from "./native";

const ext = (name: string) => (name.split(".").pop() ?? "").toLowerCase();
const norm = (s?: string | null) => (s ?? "").trim().toLowerCase();

/** What says that a file is the track's, the surest first. A rule counts only when it names one file and one track. */
const RULES: ((t: PhoneTrack, f: ScannedFile) => boolean)[] = [
  (t, f) => t.size === f.size && t.modified != null && Math.abs(t.modified - f.modified) < 2000, // moved or renamed
  (t, f) => t.name === f.name && t.size === f.size,
  // Changed and moved: the same title and artist, the same length.
  (t, f) => !!norm(f.title) && norm(t.tags.title) === norm(f.title) && norm(t.tags.artists[0]) === norm((f.artist ?? "").split(/[;\0]/)[0])
    && !!t.duration && !!f.duration && Math.abs(t.duration - f.duration) < 1.5,
];

/** Addresses whose file is another one now, not the track's own one changed: another title and another length, or the
 *  track's own file is elsewhere in the folder. */
export function replaced(old: Map<string, PhoneTrack>, files: ScannedFile[]): string[] {
  return files.filter((f) => {
    const t = old.get(f.uri);
    if (!t || f.same || RULES[0]!(t, f)) return false;
    const other = norm(f.title) !== norm(t.tags.title) && !!t.duration && !!f.duration && Math.abs(t.duration - f.duration) > 1.5;
    return other || files.some((x) => !old.has(x.uri) && RULES[0]!(t, x));
  }).map((f) => f.uri);
}

/** Address of a new file -> the track it belongs to. */
export function matchMoved(gone: PhoneTrack[], fresh: ScannedFile[]): Map<string, PhoneTrack> {
  const out = new Map<string, PhoneTrack>();
  let tracks = gone, files = fresh;
  for (const rule of RULES) {
    if (!tracks.length || !files.length) break;
    for (const t of tracks) {
      const hits = files.filter((f) => ext(f.name) === ext(t.name) && rule(t, f));
      if (hits.length !== 1 || tracks.filter((x) => ext(x.name) === ext(hits[0]!.name) && rule(x, hits[0]!)).length !== 1) continue;
      out.set(hits[0]!.uri, t);
    }
    const found = new Set(out.values());
    tracks = tracks.filter((t) => !found.has(t));
    files = files.filter((f) => !out.has(f.uri));
  }
  return out;
}
