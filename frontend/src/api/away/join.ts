// Makes what waits short before it is sent: a track's last Favorite, one edit per track, an add and a take-out of the
// same track as the take-out. Plays stay apart, each with its time.
import { FAV, PL, PL_ADD, PL_DEL, PLAYED, TRACK } from "./writes";
import type { Op } from "./store";

/** One change as POST /changes takes it, and the stored ones it stands for. */
export interface Packed {
  change: Record<string, unknown> & { id: string };
  covers: Op[];
}

type Tag = { key: string; value: string };
type Edit = Record<string, unknown> & { base?: Record<string, unknown>; custom_tags?: Tag[] };
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");
const tagMap = (t?: unknown) => new Map(((t as Tag[] | undefined) ?? []).filter((x) => x.key?.trim()).map((x) => [x.key.trim().toLowerCase(), x.value]));

/** When each detail of an edit was changed, added to `times`. */
function noteTimes(times: Record<string, string>, e: Edit, at: string | undefined) {
  if (!at || !e.base) return;
  for (const [k, v] of Object.entries(e)) {
    if (k === "base" || k === "custom_tags" || k === "delimiter") continue;
    if (k in e.base && !same(v, e.base[k])) times[k] = at;
  }
  if (!e.custom_tags) return;
  const a = tagMap(e.base.custom_tags), b = tagMap(e.custom_tags);
  for (const k of new Set([...a.keys(), ...b.keys()])) if (!same(a.get(k), b.get(k))) times[`custom:${k}`] = at;
}

export function join(ops: Op[]): Packed[] {
  const out: Packed[] = [];
  const last = new Map<string, Packed>(); // the newest change per thing, for the next one like it
  const drop = (p: Packed | undefined, into: Packed) => {
    if (!p) return;
    out.splice(out.indexOf(p), 1);
    into.covers.unshift(...p.covers);
  };
  for (const op of ops) {
    const common = { id: op.id!, at: op.at };
    const pack = (change: Record<string, unknown>): Packed => ({ change: { ...common, ...change }, covers: [op] });
    let m: RegExpMatchArray | null;
    if (FAV.test(op.path)) {
      const p = pack({ kind: "favorite", track: op.tid, favorite: !!(op.body as { favorite?: boolean }).favorite });
      drop(last.get(`fav ${op.tid}`), p);
      last.set(`fav ${op.tid}`, p);
      out.push(p);
    } else if (PLAYED.test(op.path)) out.push(pack({ kind: "played", track: op.tid }));
    else if (op.method === "PATCH" && TRACK.test(op.path)) {
      const { base, ...set } = op.body as Edit;
      const was = last.get(`edit ${op.tid}`);
      const times = { ...(was?.change.times as Record<string, string> | undefined) };
      noteTimes(times, op.body as Edit, op.at);
      const p = pack({ kind: "edit", track: op.tid, set: { ...(was?.change.set as object | undefined), ...set }, base: was ? was.change.base : base, times });
      drop(was, p);
      last.set(`edit ${op.tid}`, p);
      out.push(p);
    } else if ((m = op.path.match(PL_ADD)) && op.method === "POST") {
      const pid = decodeURIComponent(m[1]!), track = (op.body as { track_id: string }).track_id, key = `${pid} ${track}`;
      const p = pack({ kind: "playlist-add", playlist: pid, track });
      // After a removal the add stays a change of its own: the track moves to the end.
      if (last.get(key)?.change.kind === "playlist-add") drop(last.get(key), p);
      last.set(key, p);
      out.push(p);
    } else if ((m = op.path.match(PL_DEL)) && op.method === "DELETE") {
      const pid = decodeURIComponent(m[1]!), track = decodeURIComponent(m[2]!), key = `${pid} ${track}`;
      const p = pack({ kind: "playlist-remove", playlist: pid, track });
      drop(last.get(key), p);
      last.set(key, p);
      out.push(p);
    } else if ((m = op.path.match(PL)) && op.method === "PATCH" && Array.isArray((op.body as { track_ids?: unknown } | undefined)?.track_ids)) {
      const pid = decodeURIComponent(m[1]!), p = pack({ kind: "playlist-order", playlist: pid, tracks: (op.body as { track_ids: string[] }).track_ids });
      drop(last.get(`order ${pid}`), p);
      last.set(`order ${pid}`, p);
      out.push(p);
    } else {
      // Any other change of one's own, as made; a whole new pin list, Looks or sidebar order replaces the one before.
      const lib = op.tid && LIB.test(op.path);
      const p = pack({ kind: "request", method: op.method, path: lib ? "/library/{id}" : op.path, ...(op.body === undefined ? {} : { body: op.body }), ...(lib ? { track: op.tid } : {}), ...(op.tids ? { tracks: op.tids } : {}) });
      const whole = WHOLE[`${op.method} ${op.path}`];
      if (whole) {
        drop(last.get(whole), p);
        last.set(whole, p);
      }
      out.push(p);
    }
  }
  return out;
}

const LIB = /^\/library\/\d+$/;
const WHOLE: Record<string, string> = { "PUT /pins": "pins", "PUT /fx-presets": "fx", "POST /playlists/reorder": "sidebar order" };

/** A change the server takes only with feature "changes-all"; an older one gets it as a plain request. */
export const isRequest = (p: Packed) => p.change.kind === "request";
